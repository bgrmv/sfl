// Photos and videos of the league (S10.19, S15.2, S15.3, S15.6, S15.10).
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Types } from 'mongoose';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { MediaService } from '../../src/entities/media/media.service';
import {
  bearer,
  createPlayers,
  gameBody,
  isSuccess,
  moderator,
} from '../helpers/fixtures';
import { picture } from '../helpers/pictures';
import { createTestApp, TestApp } from '../helpers/test-app';

/** 1x1 PNG. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const VIDEO = 'dQw4w9WgXcQ';

describe('API: media', () => {
  let t: TestApp;
  let dir: string;
  let players: [string, string];
  let number = 0;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'sfl-media-'));
    t = await createTestApp({ MEDIA_DIR: dir });
    players = (await createPlayers(t, 2)).map(p => p.id) as [string, string];
  });
  afterAll(async () => {
    await t.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const auth = () => ({ Authorization: bearer(t) });
  const files = () => readdirSync(dir).filter(name => name.includes('.'));
  const upload = async (
    fields: Record<string, string> = {},
    content?: Buffer,
    name = 'photo.png',
  ) => {
    const req = t.api().post('/rest/media').set(auth());
    for (const [key, value] of Object.entries(fields)) req.field(key, value);
    return req.attach('file', content ?? (await picture()), name);
  };
  const add = async (fields: Record<string, string> = {}, content?: Buffer) => {
    const res = await upload(fields, content);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data as { id: string; key: string; season: number };
  };
  /** A game made straight in the base: here only its season and status matter. */
  const game = async (status: string, season = 2026) => {
    const made = await t.model('Game').create({
      ...gameBody(players, { number: 40 + ++number, season }),
      status,
    });
    return String(made._id);
  };
  const ids = async (query: object, headers = {}) => {
    const res = await t.api().get('/rest/media').query(query).set(headers);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return (res.body.data as { id: string }[]).map(m => m.id);
  };
  const fileStatus = async (id: string, query = {}) =>
    (await t.api().get(`/rest/media/${id}/file`).query(query)).status;

  describe('a photo comes in', () => {
    it('a GIF is a photo that moves and can be the preview of its game (S15.23)', async () => {
      const before = files();
      const gif = await sharp(
        Buffer.alloc(40 * 20 * 2 * 3, 90).fill(200, 2400),
        {
          raw: { width: 40, height: 40, channels: 3, pageHeight: 20 },
        },
      )
        .gif()
        .toBuffer();
      const gameId = await game('published');
      await add({ gameId });
      const res = await upload(
        { gameId },
        gif,
        'photo-2026-05-02_20-14-15.gif',
      );
      expect(res.body.data).toMatchObject({
        kind: 'photo',
        motion: true,
        takenAt: '2026-05-02T20:14:15.000Z',
      });
      const { id } = res.body.data;
      const moving = await t.api().get(`/rest/media/${id}/motion`).buffer(true);
      expect(await sharp(moving.body).metadata()).toMatchObject({
        format: 'webp',
        pages: 2,
      });
      await t
        .api()
        .patch(`/rest/media/${id}`)
        .set(auth())
        .send({ cover: true });
      const covers = await t.api().get(`/rest/media/covers?gameIds=${gameId}`);
      expect(covers.body.data[0]).toMatchObject({
        photos: 2,
        cover: { id, motion: true },
      });
      for (const one of await ids({ gameId })) {
        await t.api().delete(`/rest/media/${one}`).set(auth());
      }
      expect(files()).toEqual(before);
      const heavy = Buffer.concat([gif, Buffer.alloc(10 * 1024 * 1024)]);
      expect((await upload({}, heavy, 'a.gif')).status).toBe(413);
    });

    it('with a caption, players and a season; what is on the disk is not told', async () => {
      const before = files().length;
      const res = await upload({
        caption: ' Final ',
        playerIds: players.join(','),
        season: '2025',
        gameId: '',
      });

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        kind: 'photo',
        status: 'published',
        caption: 'Final',
        season: 2025,
        gameId: null,
        playerIds: players,
        variants: [{ size: 320, width: 40, height: 30 }],
      });
      expect(JSON.stringify(res.body)).not.toMatch(/\.png|"hash"|"bytes"/);
      // The original and its one copy
      expect(files()).toHaveLength(before + 2);
    });

    it('the season is of the game, whatever is said; without anything the year is unknown', async () => {
      const gameId = await game('published', 2024);
      expect(await add({ gameId, season: '2020' })).toMatchObject({
        season: 2024,
      });
      expect(await add()).toMatchObject({ season: null });
      expect(
        (await upload({ gameId: '64b7f0f0f0f0f0f0f0f0f0f0' })).status,
      ).toBe(404);
    });

    it('the camera tells the season when nobody does', async () => {
      const jpeg = await sharp(await picture())
        .withExif({ IFD2: { DateTimeOriginal: '2025:05:03 12:00:00' } })
        .jpeg()
        .toBuffer();
      expect(await add({}, jpeg)).toMatchObject({
        season: 2025,
        takenAt: '2025-05-03T12:00:00.000Z',
      });
    });

    it('the same file twice, even at once, is one photo', async () => {
      const content = await picture();
      const both = await Promise.all([
        upload({}, content),
        upload({}, content),
      ]);
      const again = await upload({ caption: 'Again' }, content);

      const got = [...both, again].map(r => r.body.data);
      expect(new Set(got.map(m => m.id)).size).toBe(1);
      expect(again.body.data).toMatchObject({ duplicate: true, caption: '' });
      expect(files().filter(n => !n.endsWith('.webp'))).toHaveLength(
        await t.model('Media').countDocuments(),
      );
    });

    it.each([
      ['text renamed to .png', Buffer.from('<script>alert(1)</script>'), {}],
      ['a GIF', Buffer.from('GIF89a......'), {}],
      ['a bad game id', PNG, { gameId: 'nope' }],
      ['a season that is not a number', PNG, { season: 'old' }],
      ['a caption over 200 characters', PNG, { caption: 'x'.repeat(201) }],
    ])('%s is a 400 and leaves nothing', async (_name, content, fields) => {
      const before = files().length;
      expect((await upload(fields, content)).status).toBe(400);
      expect(files()).toHaveLength(before);
    });

    it('no file is a 400, a file over the limit a 413', async () => {
      const none = await t
        .api()
        .post('/rest/media')
        .set(auth())
        .field('caption', 'x');
      expect(none.status).toBe(400);
      const big = Buffer.concat([PNG, Buffer.alloc(20 * 1024 * 1024)]);
      expect((await upload({}, big)).status).toBe(413);
    });
  });

  describe('the file', () => {
    it('is the copy of the size asked for, in WebP, kept for long; never the original', async () => {
      const { id } = await add({}, await picture(1000, 500));
      const get = (size?: number) =>
        t
          .api()
          .get(`/rest/media/${id}/file`)
          .query(size ? { size } : {})
          .buffer(true)
          .parse((r, cb) => {
            const chunks: Buffer[] = [];
            r.on('data', c => chunks.push(c));
            r.on('end', () => cb(null, Buffer.concat(chunks)));
          });

      for (const [size, width] of [
        [320, 320],
        [500, 640],
        [2560, 1000],
        [undefined, 1000],
      ] as const) {
        const res = await get(size);
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toBe('image/webp');
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['cache-control']).toContain('immutable');
        expect(await sharp(res.body).metadata()).toMatchObject({
          format: 'webp',
          width,
        });
      }
    });

    it('a broken id answers 400, an unknown one 404', async () => {
      expect(await fileStatus('not-an-id')).toBe(400);
      expect(await fileStatus('64b7f0f0f0f0f0f0f0f0f0f0')).toBe(404);
    });
  });

  describe('what is not public', () => {
    it('a hidden photo and one of a draft are in no public answer; the key opens the file', async () => {
      const draft = await add({ gameId: await game('draft', 2019) });
      const hidden = await add({ status: 'hidden', season: '2019' });
      const open = await add({ gameId: await game('published', 2019) });

      expect(await ids({ season: 2019 })).toEqual([open.id]);
      expect((await ids({ season: 2019, all: true }, auth())).sort()).toEqual(
        [draft.id, hidden.id, open.id].sort(),
      );
      const folders = await t.api().get('/rest/media/folders');
      expect(
        folders.body.data.find((f: { season: number }) => f.season === 2019),
      ).toMatchObject({ total: 1, noGame: 0, games: [{ total: 1 }] });

      expect(await fileStatus(open.id)).toBe(200);
      for (const closed of [draft, hidden]) {
        expect(await fileStatus(closed.id)).toBe(404);
        expect(await fileStatus(closed.id, { key: open.key })).toBe(404);
        expect(await fileStatus(closed.id, { key: closed.key })).toBe(200);
      }
    });

    it('`all` is only for who keeps the photos, and only they get keys', async () => {
      const user = { Authorization: `Bearer ${t.userToken}` };
      for (const headers of [{}, user]) {
        const res = await t
          .api()
          .get('/rest/media')
          .query({ all: true })
          .set(headers);
        expect(res.status).toBe(403);
      }
      const res = await t.api().get('/rest/media');
      expect(JSON.stringify(res.body)).not.toContain('"key"');
      expect(
        (await ids({ all: true }, { Authorization: moderator(t) })).length,
      ).toBeGreaterThan(0);
    });
  });

  describe('the album', () => {
    it('is filtered by season, game, players and tags: all of them or any', async () => {
      const gameId = await game('published', 2018);
      const [a, b] = players;
      const both = await add({ gameId, playerIds: players.join(',') });
      const one = await add({ season: '2018', playerIds: a });
      const none = await add({ season: '2018' });
      const tag = await t
        .model('Tag')
        .create({ label: 'rain', names: ['rain'] });
      await t
        .model('Media')
        .updateOne({ _id: none.id }, { $set: { tagIds: [tag._id] } });
      const find = (query: object) =>
        ids({ season: 2018, sort: 'old', ...query });

      expect(await find({})).toEqual([both.id, one.id, none.id]);
      expect(await find({ gameId })).toEqual([both.id]);
      expect(await find({ noGame: true })).toEqual([one.id, none.id]);
      expect(await find({ playerIds: a })).toEqual([both.id, one.id]);
      expect(await find({ playerIds: `${a},${b}` })).toEqual([both.id]);
      expect(await find({ playerIds: `${a},${b}`, match: 'any' })).toEqual([
        both.id,
        one.id,
      ]);
      const tagIds = String(tag._id);
      expect(await find({ playerIds: a, tagIds })).toEqual([]);
      expect(await find({ playerIds: a, tagIds, match: 'any' })).toHaveLength(
        3,
      );
    });

    it('comes by pages, the unknown year is a season too; out of range is a 400', async () => {
      for (let i = 0; i < 3; i++) await add();
      const all = await ids({ season: 'unknown' });
      expect(all.length).toBeGreaterThan(2);
      expect(await ids({ season: 'unknown', limit: 2, offset: 1 })).toEqual(
        all.slice(1, 3),
      );
      for (const query of [
        { limit: 0 },
        { limit: 201 },
        { offset: -1 },
        { limit: 'x' },
        { season: 'last' },
        { playerIds: 'x' },
        { all: 'maybe' },
      ]) {
        expect((await t.api().get('/rest/media').query(query)).status).toBe(
          400,
        );
      }
    });

    it('500 photos: a page by a player and a season uses an index', async () => {
      const [player] = players;
      await t.model('Media').insertMany(
        Array.from({ length: 500 }, (_, i) => ({
          file: `none-${i}.png`,
          season: 2017,
          playerIds: i % 5 ? [] : [player],
          at: new Date(Date.UTC(2017, 0, 1, i)),
        })),
      );
      const started = performance.now();
      expect(await ids({ season: 2017, playerIds: player })).toHaveLength(60);
      expect(performance.now() - started).toBeLessThan(200);
      const plan = await t
        .model('Media')
        .find({ season: 2017 })
        .sort({ at: -1 })
        .explain('queryPlanner');
      expect(JSON.stringify(plan)).toContain('IXSCAN');
      await t.model('Media').deleteMany({ season: 2017 });
    });
  });

  describe('the tag of the season and the game (S15.26)', () => {
    const numberOf = async (gameId: string) =>
      (await t.model('Game').findById(gameId).lean<{ number: number }>())!
        .number;
    const one = async (id: string) =>
      (await t.api().get('/rest/media').query({ id })).body.data[0];

    it('the number comes with the file by itself, a file without a game has none', async () => {
      const gameId = await game('published', 2024);
      const gameNumber = await numberOf(gameId);
      const res = await upload({ gameId });
      expect(res.body.data).toMatchObject({ season: 2024, gameNumber });
      const { id } = res.body.data;
      expect(await one(id)).toMatchObject({ season: 2024, gameNumber });
      const covers = await t.api().get(`/rest/media/covers?gameIds=${gameId}`);
      expect(covers.body.data[0].cover).toMatchObject({ gameNumber });

      const free = await add({ season: '2024' });
      expect(await one(free.id)).toMatchObject({ gameNumber: null });
    });

    it('follows the file to another game and the game to another number', async () => {
      const [from, to] = [await game('published'), await game('published')];
      const { id } = await add({ gameId: from });
      const moved = await t
        .api()
        .patch(`/rest/media/${id}`)
        .set(auth())
        .send({ gameId: to });
      expect(moved.body.data.gameNumber).toBe(await numberOf(to));
      await t.model('Game').updateOne({ _id: to }, { $set: { number: 999 } });
      expect((await one(id)).gameNumber).toBe(999);
    });

    it('finds by the number: in one season, in all of them, nothing of a draft for a visitor', async () => {
      const made = async (season: number, status = 'published') => {
        const gameId = await game(status, season);
        await t
          .model('Game')
          .updateOne({ _id: gameId }, { $set: { number: 7 } });
        return (await add({ gameId })).id;
      };
      const a = await made(2021);
      const b = await made(2022);
      const draft = await made(2023, 'draft');
      expect(await ids({ gameNumber: 7, season: 2021 })).toEqual([a]);
      expect((await ids({ gameNumber: 7 })).sort()).toEqual([a, b].sort());
      expect(await ids({ gameNumber: 7, season: 2023 })).toEqual([]);
      expect(
        await ids({ gameNumber: 7, season: 2023, all: true }, auth()),
      ).toEqual([draft]);
      expect(await ids({ gameNumber: 8, season: 2021 })).toEqual([]);
      const bad = await t.api().get('/rest/media?gameNumber=x');
      expect(bad.status).toBe(400);
    });
  });

  describe('changes', () => {
    it('one photo: the caption and the links; a delete takes the original and the copies', async () => {
      const before = files().length;
      const { id } = await add({ playerIds: players[0] });
      const patched = await t
        .api()
        .patch(`/rest/media/${id}`)
        .set(auth())
        .send({ caption: 'New', playerIds: [], season: 2023 });
      expect(patched.body.data).toMatchObject({
        caption: 'New',
        playerIds: [],
        season: 2023,
      });

      const removed = await t.api().delete(`/rest/media/${id}`).set(auth());
      expect(isSuccess(removed.status)).toBe(true);
      expect(files()).toHaveLength(before);
      expect(await fileStatus(id)).toBe(404);
      expect(
        (await t.api().delete(`/rest/media/${id}`).set(auth())).status,
      ).toBe(404);
    });

    it('the original comes back byte for byte, only to who keeps the photos (S15.14)', async () => {
      const content = await sharp({
        create: { width: 40, height: 30, channels: 3, background: '#0a0' },
      })
        .jpeg()
        .toBuffer();
      const { id, key } = await add({}, content);
      const path = `/rest/media/${id}/original`;

      const res = await t.api().get(path).set(auth()).buffer(true);
      expect(res.status).toBe(200);
      expect(Buffer.compare(res.body, content)).toBe(0);
      expect(res.headers['content-type']).toBe('image/jpeg');
      expect(res.headers['content-disposition']).toContain(`sfl-${id}.jpg`);
      expect(res.headers['cache-control']).toContain('no-store');
      // The key of a hidden photo does not open it
      expect((await t.api().get(`${path}?key=${key}`)).status).toBe(401);

      await t.model('Media').updateOne({ _id: id }, { source: 'youtube' });
      expect((await t.api().get(path).set(auth())).status).toBe(404);
    });

    it('many photos: players and tags are added, the season of a game stays', async () => {
      const [a, b] = players;
      const free = await add({ playerIds: a });
      const ofGame = await add({ gameId: await game('published', 2022) });

      const res = await t
        .api()
        .patch('/rest/media/bulk')
        .set(auth())
        .send({
          ids: [free.id, ofGame.id],
          season: 2016,
          status: 'hidden',
          addPlayerIds: [b],
          addTags: ['old photo'],
        });

      expect(res.status, JSON.stringify(res.body)).toBe(200);
      const by = (id: string) =>
        res.body.data.find((m: { id: string }) => m.id === id);
      expect(by(free.id)).toMatchObject({
        season: 2016,
        status: 'hidden',
        playerIds: [a, b],
      });
      expect(by(ofGame.id)).toMatchObject({ season: 2022, playerIds: [b] });
      const tag = await t.model('Tag').findOne({ names: 'oldphoto' });
      expect(by(free.id).tagIds).toEqual([String(tag._id)]);
    });

    it('the summary counts what waits and the space', async () => {
      const get = async () =>
        (await t.api().get('/rest/media/summary').set(auth())).body.data;
      const before = await get();
      await add({ status: 'hidden' });
      const after = await get();
      expect(after).toMatchObject({
        total: before.total + 1,
        hidden: before.hidden + 1,
        published: before.published,
        untagged: before.untagged + 1,
      });
      expect(after.bytes).toBeGreaterThan(before.bytes);
    });

    it('an anonymized player is taken off the photos, the others stay on them', async () => {
      const [gone, stays] = (await createPlayers(t, 2)).map(p => p.id);
      const { id } = await add({ playerIds: `${gone},${stays}` });
      await t.api().post(`/rest/players/${gone}/anonymize`).set(auth());
      const stored = await t.model('Media').findById(id);
      expect(stored.toJSON().playerIds).toEqual([stays]);
    });
  });

  describe('the preview of a game (S15.21)', () => {
    const covers = async (...gameIds: string[]) => {
      const res = await t
        .api()
        .get('/rest/media/covers')
        .query({ gameIds: gameIds.join(',') });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      return res.body.data as {
        gameId: string;
        photos: number;
        videos: number;
        cover: { id: string; cover?: boolean };
      }[];
    };
    const patch = (id: string, body: object) =>
      t.api().patch(`/rest/media/${id}`).set(auth()).send(body);

    it('is the first photo until one is chosen; a new choice replaces the old one', async () => {
      const gameId = await game('published');
      const empty = await game('published');
      const a = await add({ gameId });
      const b = await add({ gameId });
      const c = await add({ gameId });
      expect(await covers(gameId, empty)).toEqual([
        expect.objectContaining({
          gameId,
          photos: 3,
          videos: 0,
          cover: expect.objectContaining({ id: a.id }),
        }),
      ]);

      for (const { id } of [b, c]) {
        const res = await patch(id, { cover: true });
        expect(res.body.data).toMatchObject({ id, cover: true });
        expect((await covers(gameId))[0].cover.id).toBe(id);
      }
      expect(
        await t.model('Media').countDocuments({
          gameId: new Types.ObjectId(gameId),
          cover: true,
        }),
      ).toBe(1);

      await patch(c.id, { cover: false });
      expect((await covers(gameId))[0].cover.id).toBe(a.id);
    });

    it('a photo is before a video, a video alone is the preview too', async () => {
      const gameId = await game('published');
      const video = await add({ gameId });
      await t
        .model('Media')
        .updateOne({ _id: video.id }, { $set: { kind: 'video' } });
      expect(await covers(gameId)).toMatchObject([
        { photos: 0, videos: 1, cover: { id: video.id } },
      ]);
      const photo = await add({ gameId });
      expect(await covers(gameId)).toMatchObject([
        { photos: 1, videos: 1, cover: { id: photo.id } },
      ]);
      await t.api().delete(`/rest/media/${video.id}`).set(auth());
    });

    it('a draft has none, a hidden choice gives way to the next one', async () => {
      const draft = await game('draft');
      const inDraft = await add({ gameId: draft });
      await patch(inDraft.id, { cover: true });
      expect(await covers(draft)).toEqual([]);

      const gameId = await game('published');
      const a = await add({ gameId });
      const b = await add({ gameId });
      await patch(b.id, { cover: true });
      await patch(b.id, { status: 'hidden' });
      expect(await covers(gameId)).toMatchObject([
        { photos: 1, cover: { id: a.id } },
      ]);
    });

    it('the staff see the preview of a draft, with a key; a visitor asks in vain (S15.30)', async () => {
      const draft = await game('draft');
      const { id } = await add({ gameId: draft });
      const ask = (gameId: string, headers = {}) =>
        t
          .api()
          .get(`/rest/media/covers?drafts=1&gameIds=${gameId}`)
          .set(headers);
      expect((await ask(draft)).body.data).toEqual([]);
      const [{ cover }] = (await ask(draft, auth())).body.data;
      expect(cover.id).toBe(id);
      const file = `/rest/media/${id}/file?size=320`;
      expect((await t.api().get(file)).status).toBe(404);
      expect((await t.api().get(`${file}&key=${cover.key}`)).status).toBe(200);

      const gameId = await game('published');
      await add({ gameId });
      const open = await ask(gameId, auth());
      expect(open.body.data[0].cover.key).toBeUndefined();
    });

    it('needs a game; leaving the game ends it, one by one and in bulk', async () => {
      expect((await patch((await add()).id, { cover: true })).status).toBe(400);
      const [from, to] = [await game('published'), await game('published')];
      const kept = await add({ gameId: to });
      await patch(kept.id, { cover: true });
      const one = await add({ gameId: from });
      const two = await add({ gameId: from });

      await patch(one.id, { cover: true });
      const moved = await patch(one.id, { gameId: to });
      expect(moved.status).toBe(200);
      expect(moved.body.data.cover).toBeUndefined();
      await patch(two.id, { cover: true });
      const bulk = await t
        .api()
        .patch('/rest/media/bulk')
        .set(auth())
        .send({ ids: [two.id], gameId: to });
      expect(bulk.status).toBe(200);
      expect((await covers(to))[0].cover.id).toBe(kept.id);

      // Saying the same game again changes nothing
      await patch(kept.id, { gameId: to });
      expect((await covers(to))[0].cover.cover).toBe(true);
    });

    it('two choices at once leave one', async () => {
      const gameId = await game('published');
      const list = [await add({ gameId }), await add({ gameId })];
      await Promise.all(list.map(m => patch(m.id, { cover: true })));
      expect(
        await t.model('Media').countDocuments({
          gameId: new Types.ObjectId(gameId),
          cover: true,
        }),
      ).toBe(1);
    });

    it.each(['', 'nope', Array(61).fill('64b7f0f0f0f0f0f0f0f0f0f0').join(',')])(
      'the games %# asked wrongly are a 400',
      async gameIds => {
        const res = await t.api().get('/rest/media/covers').query({ gameIds });
        expect(res.status).toBe(400);
      },
    );
  });

  describe('the order of an album (S15.24)', () => {
    const order = (gameId: string, was: string[], ids: string[] | null) =>
      t.api().put('/rest/media/order').set(auth()).send({ gameId, was, ids });
    const album = (gameId: string) => ids({ gameId, sort: 'old' });
    const three = async (gameId: string) => {
      const made: string[] = [];
      for (let i = 0; i < 3; i++) made.push((await add({ gameId })).id);
      return made as [string, string, string];
    };

    it('is kept whole, told as numbers; a new photo goes to the end, the first photo is the preview', async () => {
      const gameId = await game('published');
      const [a, b, c] = await three(gameId);
      expect(await album(gameId)).toEqual([a, b, c]);

      const res = await order(gameId, [a, b, c], [c, a, b]);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(
        res.body.data.map((m: { id: string; place: number }) => [
          m.id,
          m.place,
        ]),
      ).toEqual([
        [c, 1],
        [a, 2],
        [b, 3],
      ]);
      const late = (await add({ gameId })).id;
      expect(await album(gameId)).toEqual([c, a, b, late]);
      expect(await ids({ gameId, sort: 'old', limit: 2, offset: 1 })).toEqual([
        a,
        b,
      ]);
      const covers = await t.api().get(`/rest/media/covers?gameIds=${gameId}`);
      expect(covers.body.data[0].cover.id).toBe(c);

      const back = await order(gameId, [c, a, b, late], null);
      expect(back.status).toBe(200);
      expect(back.body.data[0].place).toBeUndefined();
      expect(await album(gameId)).toEqual([a, b, c, late]);
    });

    it('of somebody else is not wiped: the second one gets a 409', async () => {
      const gameId = await game('published');
      const [a, b, c] = await three(gameId);
      expect((await order(gameId, [a, b, c], [b, a, c])).status).toBe(200);
      expect((await order(gameId, [a, b, c], [c, b, a])).status).toBe(409);
      expect((await order(gameId, [a, b, c], null)).status).toBe(409);
      expect(await album(gameId)).toEqual([b, a, c]);

      // A photo came or went meanwhile
      await t.api().delete(`/rest/media/${c}`).set(auth());
      expect((await order(gameId, [b, a, c], [a, b, c])).status).toBe(409);
      expect((await order(gameId, [b, a], [a, b])).status).toBe(200);
    });

    it('takes every photo of the game once and no other', async () => {
      const gameId = await game('published');
      const [a, b, c] = await three(gameId);
      const other = (await add()).id;
      for (const wrong of [
        [a, b],
        [a, b, b],
        [a, b, other],
        [a, b, c, other],
      ]) {
        expect((await order(gameId, [a, b, c], wrong)).status).toBe(400);
      }
      expect(
        (await order(gameId, [a, b, c, other], [other, a, b, c])).status,
      ).toBe(409);
    });

    it('is of one game: a photo moved to another one loses its number, a caption does not take it', async () => {
      const [from, to] = [await game('published'), await game('published')];
      const [a, b, c] = await three(from);
      const [x, y, z] = await three(to);
      await order(from, [a, b, c], [c, b, a]);
      await order(to, [x, y, z], [z, y, x]);
      const patch = (id: string, input: object) =>
        t.api().patch(`/rest/media/${id}`).set(auth()).send(input);
      await patch(c, { caption: 'Goal', gameId: from });
      expect(await album(from)).toEqual([c, b, a]);
      await patch(c, { gameId: to });
      await t
        .api()
        .patch('/rest/media/bulk')
        .set(auth())
        .send({ ids: [b], gameId: to });
      expect(await album(to)).toEqual([z, y, x, b, c]);
      expect(await album(from)).toEqual([a]);
    });
  });

  describe('a video of YouTube', () => {
    const send = (url: string) =>
      t
        .api()
        .post('/rest/media/youtube')
        .set(auth())
        .send({ url, caption: 'Highlights', season: 2026 });

    it('its picture is taken once by the server and served from here', async () => {
      const ask = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status: 404 }))
        .mockResolvedValueOnce(
          new Response(new Uint8Array(await picture(480, 360))),
        );
      const res = await send(`https://youtu.be/${VIDEO}?si=x`);

      expect(res.status, JSON.stringify(res.body)).toBe(201);
      expect(res.body.data).toMatchObject({
        kind: 'video',
        source: 'youtube',
        videoId: VIDEO,
        caption: 'Highlights',
      });
      expect(ask.mock.calls.map(c => c[0])).toEqual([
        `https://i.ytimg.com/vi/${VIDEO}/maxresdefault.jpg`,
        `https://i.ytimg.com/vi/${VIDEO}/hqdefault.jpg`,
      ]);
      expect(await fileStatus(res.body.data.id)).toBe(200);
      expect(await ids({ kind: 'video' })).toEqual([res.body.data.id]);

      const again = await send(`https://www.youtube.com/watch?v=${VIDEO}`);
      expect(again.body.data).toMatchObject({
        id: res.body.data.id,
        duplicate: true,
      });
      expect(ask).toHaveBeenCalledTimes(2);
    });

    it('another site is a 400 without a request, no video is a 400, no answer is a 503', async () => {
      const ask = vi.spyOn(globalThis, 'fetch').mockClear();
      expect((await send('https://vimeo.com/1')).status).toBe(400);
      expect(ask).not.toHaveBeenCalled();
      ask.mockResolvedValue(new Response(null, { status: 404 }));
      expect((await send('https://youtu.be/aaaaaaaaaaa')).status).toBe(400);
      ask.mockRejectedValue(new TypeError('fetch failed'));
      expect((await send('https://youtu.be/aaaaaaaaaaa')).status).toBe(503);
      ask.mockRestore();
    });
  });

  it('the check finds files nobody needs and lost ones; erases only old files, only ours, only with `apply`', async () => {
    const lost = await add();
    const { file } = await t.model('Media').findById(lost.id).lean();
    rmSync(join(dir, file));
    const extra = '00000000-0000-4000-8000-000000000001-320.webp';
    const fresh = '00000000-0000-4000-8000-000000000002.jpg';
    for (const name of [extra, fresh, 'notes.txt']) {
      await writeFile(join(dir, name), 'x');
    }
    const old = new Date(Date.now() - 2 * 3_600_000);
    await utimes(join(dir, extra), old, old);
    const check = async (body: object) =>
      (await t.api().post('/rest/media/check').set(auth()).send(body)).body
        .data;

    const dry = await check({});
    expect(dry).toMatchObject({ applied: false, erased: 0 });
    expect(dry.filesWithoutRecord.sort()).toEqual([extra, fresh]);
    expect(dry.recordsWithoutFile).toContain(lost.id);
    expect(existsSync(join(dir, extra))).toBe(true);

    expect(await check({ apply: true })).toMatchObject({ erased: 1 });
    expect(existsSync(join(dir, extra))).toBe(false);
    expect(existsSync(join(dir, fresh))).toBe(true);
    expect(existsSync(join(dir, 'notes.txt'))).toBe(true);
    await t.api().delete(`/rest/media/${lost.id}`).set(auth());
  });

  it('one photo is found by its id; a hidden one is not found by a visitor', async () => {
    const [open, hidden] = [await add(), await add({ status: 'hidden' })];
    const one = async (id: string, query = '') =>
      (
        await t
          .api()
          .get(`/rest/media?id=${id}${query}`)
          .set(query ? auth() : {})
      ).body.data.map((m: { id: string }) => m.id);
    expect(await one(open.id)).toEqual([open.id]);
    expect(await one(hidden.id)).toEqual([]);
    expect(await one(hidden.id, '&all=true')).toEqual([hidden.id]);
    for (const { id } of [open, hidden]) {
      await t.api().delete(`/rest/media/${id}`).set(auth());
    }
  });

  it('when the place is full a new photo is a 507 with the reason, the album works', async () => {
    const media = t.app.get(MediaService, { strict: false });
    const limit = media['limit'];
    Object.assign(media, { limit: 10 });
    const res = await upload();
    Object.assign(media, { limit });
    expect(res.status).toBe(507);
    expect(res.body.error.message).toContain('full');
    expect((await t.api().get('/rest/media')).status).toBe(200);
  });

  it('the migration of the old photos: a dry run, the copies, idempotent, a lost file is named', async () => {
    await t.model('Media').deleteMany({});
    const gameId = new Types.ObjectId(await game('published', 2021));
    const player = new Types.ObjectId(players[0]);
    const media = t.model('Media').collection;
    const createdAt = new Date('2021-03-01T00:00:00Z');
    const old = (file: string, more: object) => ({
      _id: new Types.ObjectId(),
      file,
      mime: 'image/png',
      size: 1,
      caption: '',
      gameId: null,
      playerId: null,
      createdAt,
      ...more,
    });
    await writeFile(join(dir, 'old-1.png'), await picture(700, 400));
    const docs = [
      old('old-1.png', { gameId, playerId: player }),
      old('lost.png', {}),
    ];
    await media.insertMany(docs);
    const run = async (body: object) =>
      (
        await t
          .api()
          .post('/rest/migrations/media-copies')
          .set(auth())
          .send(body)
      ).body.data;

    expect(await run({})).toMatchObject({
      applied: false,
      photos: 2,
      photosChanged: 0,
    });
    expect(existsSync(join(dir, 'old-1-320.webp'))).toBe(false);

    expect(await run({ apply: true })).toEqual({
      applied: true,
      photos: 2,
      photosChanged: 1,
      repeats: 0,
      failed: [String(docs[1]._id)],
    });
    const stored = await media.findOne({ _id: docs[0]._id });
    expect(stored).toMatchObject({
      season: 2021,
      playerIds: [player],
      at: createdAt,
      status: 'published',
    });
    expect(stored).not.toHaveProperty('playerId');
    expect(await fileStatus(String(docs[0]._id), { size: 320 })).toBe(200);

    expect(await run({ apply: true })).toMatchObject({
      photos: 1,
      photosChanged: 0,
    });
  });
});
