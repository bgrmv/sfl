// Videos as files (S15.20): what comes in, how it is given by parts, who sees it.
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { MediaService } from '../../src/entities/media/media.service';
import { bearer, createPlayers, gameBody } from '../helpers/fixtures';
import { mp4 } from '../helpers/mp4';
import { webm } from '../helpers/webm';
import { movingPicture, picture } from '../helpers/pictures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: videos as files (S15.20)', () => {
  let t: TestApp;
  let dir: string;
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'sfl-video-'));
    t = await createTestApp({ MEDIA_DIR: dir });
  });
  afterAll(async () => {
    await t.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const auth = () => ({ Authorization: bearer(t) });
  const album = () => readdirSync(dir).filter(n => /\./.test(n));
  const incoming = () => readdirSync(join(dir, 'incoming'));
  const send = (
    video: Buffer | null,
    cover?: Buffer,
    fields: Record<string, string> = {},
  ) => {
    const req = t.api().post('/rest/media/video').set(auth());
    for (const [key, value] of Object.entries(fields)) req.field(key, value);
    if (video) req.attach('file', video, 'goal.mp4');
    if (cover) req.attach('cover', cover, 'goal.jpg');
    return req;
  };
  const add = async (...args: Parameters<typeof send>) => {
    const res = await send(...args);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data as { id: string; key: string };
  };
  const watch = (id: string, range?: string, key?: string) => {
    const req = t.api().get(`/rest/media/${id}/video`).buffer(true);
    if (range) req.set('Range', range);
    if (key) req.query({ key });
    return req.parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on('data', c => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
  };
  /** Erased after the answer is sent: not a moment later than this. */
  const nothingLeft = () =>
    vi.waitFor(() => expect(incoming()).toEqual([]), 2000);

  it('comes with its picture, its length and the links of a photo; is given as it came', async () => {
    const content = mp4();
    const before = album().length;
    const res = await send(content, await picture(800, 450), {
      caption: 'The goal',
      season: '2026',
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data).toMatchObject({
      kind: 'video',
      source: 'upload',
      videoId: null,
      duration: 75,
      caption: 'The goal',
      season: 2026,
      variants: [{ size: 320 }, { size: 640 }, { size: 1280, width: 800 }],
    });
    // The video and three copies of its picture
    expect(album()).toHaveLength(before + 4);
    await nothingLeft();

    const whole = await watch(res.body.data.id);
    expect(whole.status).toBe(200);
    expect(whole.headers).toMatchObject({
      'content-type': 'video/mp4',
      'accept-ranges': 'bytes',
      'content-length': String(content.length),
      'x-content-type-options': 'nosniff',
    });
    expect(whole.headers['cache-control']).toContain('immutable');
    expect(content.equals(whole.body)).toBe(true);
    const { bytes } = (await t.api().get('/rest/media/summary').set(auth()))
      .body.data;
    expect(bytes).toBeGreaterThan(content.length);
  });

  it('is given by parts; a part that is not there is a 416', async () => {
    const content = mp4();
    const { id } = await add(content);
    const size = content.length;
    for (const [range, start, end] of [
      ['bytes=0-1', 0, 1],
      ['bytes=100-', 100, size - 1],
      ['bytes=-10', size - 10, size - 1],
      [`bytes=5-${size * 2}`, 5, size - 1],
    ] as const) {
      const res = await watch(id, range);
      expect(res.status, range).toBe(206);
      expect(res.headers['content-range']).toBe(
        `bytes ${start}-${end}/${size}`,
      );
      expect(content.subarray(start, end + 1).equals(res.body)).toBe(true);
    }
    const past = await watch(id, `bytes=${size}-`);
    expect(past.status).toBe(416);
    expect(past.headers['content-range']).toBe(`bytes */${size}`);
    expect((await watch(id, 'lines=1-2')).status).toBe(200);
  });

  it('without a picture it has a dark one of its shape', async () => {
    const { id } = await add(mp4({ turned: true }));
    const res = await t.api().get(`/rest/media/${id}/file`).buffer(true);
    expect(await sharp(res.body).metadata()).toMatchObject({
      width: 720,
      height: 1280,
    });
  });

  it('a hidden one and one of a draft open only by the key', async () => {
    const players = (await createPlayers(t, 2)).map(p => p.id);
    const game = await t.model('Game').create({
      ...gameBody(players as [string, string], { number: 77, season: 2026 }),
      status: 'draft',
    });
    for (const fields of [{ status: 'hidden' }, { gameId: String(game._id) }]) {
      const { id, key } = await add(mp4(), undefined, fields as never);
      expect((await watch(id)).status).toBe(404);
      expect((await watch(id, undefined, 'wrong')).status).toBe(404);
      const open = await watch(id, 'bytes=0-9', key);
      expect(open.status).toBe(206);
      expect(open.headers['cache-control']).toContain('private');
    }
    // A photo is not a video
    const photo = await t
      .api()
      .post('/rest/media')
      .set(auth())
      .attach('file', await picture(), 'a.png');
    expect((await watch(photo.body.data.id)).status).toBe(404);
  });

  it('what cannot be on the site is refused with the reason, and nothing is left on the disk', async () => {
    const files = album();
    const count = await t.model('Media').countDocuments();
    const refused = async (sent: ReturnType<typeof send>, why: string) => {
      const res = await sent;
      expect(res.status, why).toBe(400);
      expect(JSON.stringify(res.body)).toContain(why);
    };
    await refused(send(mp4({ video: 'hvc1' })), 'H.264');
    await refused(send(Buffer.from('<script>')), 'MP4');
    await refused(send(null), 'no video');
    await refused(send(mp4(), Buffer.from('not a picture')), 'error');
    // The fields are read after the files have come
    await refused(send(mp4(), undefined, { gameId: 'x' }), 'gameId');
    expect(
      (await send(mp4(), undefined, { gameId: '64b7f0f0f0f0f0f0f0f0f0f0' }))
        .status,
    ).toBe(404);
    expect(album()).toEqual(files);
    expect(await t.model('Media').countDocuments()).toBe(count);
    await nothingLeft();
  });

  it('a full place is a 507; the same file twice, even at once, is one video', async () => {
    const media = t.app.get(MediaService, { strict: false });
    const limit = media['limit'];
    Object.assign(media, { limit: 10 });
    expect((await send(mp4())).status).toBe(507);
    Object.assign(media, { limit });

    const content = mp4();
    const both = await Promise.all([send(content), send(content)]);
    const again = await send(content);
    expect(new Set([...both, again].map(r => r.body.data.id)).size).toBe(1);
    expect(again.body.data.duplicate).toBe(true);
    await nothingLeft();
  });

  it('a broken connection leaves nothing', async () => {
    if (!t.app.getHttpServer().listening) await t.app.listen(0);
    const { port } = t.app.getHttpServer().address() as AddressInfo;
    await new Promise<void>(done => {
      const req = httpRequest({
        port,
        method: 'POST',
        path: '/rest/media/video',
        headers: {
          ...auth(),
          'Content-Type': 'multipart/form-data; boundary=x',
          'Content-Length': 1_000_000,
        },
      });
      req.on('error', () => done());
      req.write(
        '--x\r\nContent-Disposition: form-data; name="file"; filename="a.mp4"\r\n\r\n',
      );
      req.write(Buffer.alloc(100_000));
      void vi
        .waitFor(() => expect(incoming()).toHaveLength(1), 2000)
        .finally(() => req.destroy());
    });
    await nothingLeft();
  });

  it('the moving preview comes with the video, is given as it came and goes with it (S15.22)', async () => {
    const files = album();
    const frames = await movingPicture();
    const withMotion = (motion: Buffer, fields?: Record<string, string>) =>
      send(mp4(), undefined, fields).attach('motion', motion, 'goal.webp');
    const { id, key, motion } = (await withMotion(frames)).body.data;
    expect(motion).toBe(true);
    const get = (of: string, query = {}) =>
      t.api().get(`/rest/media/${of}/motion`).query(query).buffer(true);
    const res = await get(id);
    expect(res.headers['content-type']).toBe('image/webp');
    expect(res.headers['cache-control']).toContain('immutable');
    expect(frames.equals(res.body)).toBe(true);

    await t
      .api()
      .patch(`/rest/media/${id}`)
      .set(auth())
      .send({ status: 'hidden' });
    expect((await get(id)).status).toBe(404);
    expect((await get(id, { key })).status).toBe(200);
    const plain = await add(mp4());
    expect((await get(plain.id)).status).toBe(404);

    expect((await withMotion(await picture())).status).toBe(400);
    expect((await withMotion(Buffer.alloc(2 ** 21 + 1))).status).toBe(413);
    const check = await t.api().post('/rest/media/check').set(auth()).send({});
    expect(check.body.data.filesWithoutRecord).toEqual([]);
    for (const one of [id, plain.id]) {
      await t.api().delete(`/rest/media/${one}`).set(auth());
    }
    expect(album()).toEqual(files);
    await nothingLeft();
  });

  it('a video without a moving preview gets one later, once (S15.28)', async () => {
    const files = album();
    const frames = await movingPicture();
    const put = (id: string, motion?: Buffer) => {
      const req = t.api().post(`/rest/media/${id}/motion`).set(auth());
      return motion ? req.attach('motion', motion, 'p.webp') : req;
    };
    const bytes = async () =>
      (await t.api().get('/rest/media/summary').set(auth())).body.data.bytes;
    const { id } = await add(mp4());
    const before = await bytes();

    expect((await put(id)).status).toBe(400);
    expect((await put(id, await picture())).status).toBe(400);
    expect((await put(id, Buffer.alloc(2 ** 21 + 1))).status).toBe(413);
    const both = await Promise.all([put(id, frames), put(id, frames)]);
    expect(both.map(r => r.status).sort()).toEqual([201, 409]);
    expect(both.find(r => r.status === 201)!.body.data).toMatchObject({
      id,
      motion: true,
    });
    expect((await put(id, frames)).status).toBe(409);
    expect(await bytes()).toBe(before + frames.length);
    const res = await t.api().get(`/rest/media/${id}/motion`).buffer(true);
    expect(frames.equals(res.body)).toBe(true);

    const photo = await t
      .api()
      .post('/rest/media')
      .set(auth())
      .attach('file', await picture(), 'a.png');
    expect((await put(photo.body.data.id, frames)).status).toBe(404);
    expect((await put('0'.repeat(24), frames)).status).toBe(404);
    for (const one of [id, photo.body.data.id]) {
      await t.api().delete(`/rest/media/${one}`).set(auth());
    }
    expect(album()).toEqual(files);
    await nothingLeft();
  });

  it('a WebM is given as a WebM; its day and its picture come from the files (S15.23)', async () => {
    const files = album();
    const frames = await movingPicture();
    const post = (video: Buffer, name: string) =>
      t.api().post('/rest/media/video').set(auth()).attach('file', video, name);

    const content = webm({ takenAt: '2026-04-25T16:30:00Z' });
    const res = await post(content, 'a.webm').attach(
      'motion',
      frames,
      'a.webp',
    );
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data).toMatchObject({
      kind: 'video',
      motion: true,
      season: 2026,
      takenAt: '2026-04-25T19:30:00.000Z',
      variants: [{ size: 320, width: 16, height: 9 }],
    });
    const { id } = res.body.data;
    const part = await watch(id, 'bytes=0-9');
    expect(part.status).toBe(206);
    expect(part.headers['content-type']).toBe('video/webm');
    expect(part.headers['content-disposition']).toBe(
      `inline; filename="sfl-${id}.webm"`,
    );
    const original = await t
      .api()
      .get(`/rest/media/${id}/original`)
      .set(auth());
    expect(original.headers['content-type']).toBe('video/webm');

    const named = await post(webm(), 'video-2026-05-02_20-14-15.webm');
    expect(named.body.data.takenAt).toBe('2026-05-02T20:14:15.000Z');
    const check = await t.api().post('/rest/media/check').set(auth()).send({});
    expect(check.body.data.filesWithoutRecord).toEqual([]);
    for (const one of [id, named.body.data.id]) {
      await t.api().delete(`/rest/media/${one}`).set(auth());
    }
    expect(album()).toEqual(files);
  });

  it('a delete takes the video and its pictures; the original is the same file', async () => {
    const files = album();
    const content = mp4();
    const { id } = await add(content);
    const original = await t
      .api()
      .get(`/rest/media/${id}/original`)
      .set(auth());
    expect(original.headers['content-type']).toBe('video/mp4');
    const name = album().find(n => n.endsWith('.mp4') && !files.includes(n))!;
    expect(statSync(join(dir, name)).size).toBe(content.length);
    const check = await t.api().post('/rest/media/check').set(auth()).send({});
    expect(check.body.data).toMatchObject({
      filesWithoutRecord: [],
      recordsWithoutFile: [],
    });
    await t.api().delete(`/rest/media/${id}`).set(auth());
    expect(album()).toEqual(files);
  });
});
