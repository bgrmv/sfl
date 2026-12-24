// Photos of people (S15.4): the admin's for a player, the own one of the person above it.
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { bearer, createPlayers, isSuccess } from '../helpers/fixtures';
import { picture } from '../helpers/pictures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: avatars', () => {
  let t: TestApp;
  let dir: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'sfl-avatars-'));
    t = await createTestApp({ MEDIA_DIR: dir });
  });
  afterAll(async () => {
    await t.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const auth = () => ({ Authorization: bearer(t) });
  const user = () => ({ Authorization: `Bearer ${t.userToken}` });
  const files = () => readdirSync(join(dir, 'avatars')).length;
  const player = async () => (await createPlayers(t, 1))[0].id as string;
  const shown = async (id: string) =>
    (await t.api().get(`/rest/players/${id}`)).body.data;
  const setPhoto = async (id: string) =>
    t
      .api()
      .post(`/rest/players/${id}/photo`)
      .set(auth())
      .field('crop', JSON.stringify({ x: 0, y: 0, size: 0.5 }))
      .attach('file', await picture(200, 200), 'a.png');

  it('an admin sets the photo of a player: every size is served, a new one replaces the files', async () => {
    const id = await player();
    const before = files();
    const res = await setPhoto(id);

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const { photo } = res.body.data as { photo: string };
    expect(photo).toMatch(/^avatars\/[0-9a-f-]{36}$/);
    expect((await shown(id)).photo).toBe(photo);
    for (const size of [64, 128, 256, 512]) {
      const file = await t.api().get(`/rest/${photo}/${size}`).buffer(true);
      expect(file.status).toBe(200);
      expect(file.headers['cache-control']).toContain('immutable');
      expect(await sharp(file.body).metadata()).toMatchObject({ width: size });
    }

    await setPhoto(id);
    expect(files()).toBe(before + 4);
    expect((await t.api().get(`/rest/${photo}/64`)).status).toBe(404);

    const removed = await t
      .api()
      .delete(`/rest/players/${id}/photo`)
      .set(auth());
    expect(isSuccess(removed.status)).toBe(true);
    expect((await shown(id)).photo).toBeUndefined();
    expect(files()).toBe(before);
  });

  it('a photo of the album can be the photo of a player', async () => {
    const id = await player();
    const media = await t
      .api()
      .post('/rest/media')
      .set(auth())
      .attach('file', await picture(300, 200), 'a.png');
    const res = await t
      .api()
      .post(`/rest/players/${id}/photo`)
      .set(auth())
      .send({ mediaId: media.body.data.id });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect((await shown(id)).photo).toBe(res.body.data.photo);
  });

  it('a wrong size or key, no file, a bad crop and an unknown player are refused', async () => {
    const id = await player();
    const { photo } = (await setPhoto(id)).body.data;
    expect((await t.api().get(`/rest/${photo}/100`)).status).toBe(404);
    expect((await t.api().get('/rest/avatars/..%2F..%2Fx/64')).status).toBe(
      404,
    );

    const post = (path: string) => t.api().post(path).set(auth());
    expect((await post(`/rest/players/${id}/photo`)).status).toBe(400);
    expect(
      (
        await post(`/rest/players/${id}/photo`)
          .field('crop', '{"x":2,"y":0,"size":1}')
          .attach('file', await picture(), 'a.png')
      ).status,
    ).toBe(400);
    const before = files();
    expect((await setPhoto('64b7f0f0f0f0f0f0f0f0f0f0')).status).toBe(404);
    expect(files()).toBe(before);
  });

  it('the own photo of a signed-in person: set, taken away; a guest has none', async () => {
    const own = async () =>
      (await t.api().get('/rest/me').set(user())).body.data.avatar;
    const before = files();
    const res = await t
      .api()
      .post('/rest/me/avatar')
      .set(user())
      .attach('file', await picture(100, 100), 'me.png');
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(await own()).toBe(res.body.data.avatar);

    await t.api().delete('/rest/me/avatar').set(user());
    expect(await own()).toBeNull();
    expect(files()).toBe(before);
    expect((await t.api().post('/rest/me/avatar')).status).toBe(401);
  });

  it('the Google photo is copied when the person asks, and only from Google', async () => {
    const me = (await t.api().get('/rest/me').set(user())).body.data.id;
    const say = (picture: string) =>
      t
        .model('User')
        .updateOne(
          { _id: new mongoose.Types.UUID(me) },
          {
            $set: { identities: [{ provider: 'google', sub: 'g-1', picture }] },
          },
        );
    const ask = vi.spyOn(globalThis, 'fetch');
    const take = () => t.api().post('/rest/me/avatar/google').set(user());

    await say('https://evil.example/a=s96-c');
    expect((await take()).status).toBe(400);
    expect(ask).not.toHaveBeenCalled();

    ask.mockResolvedValue(new Response(new Uint8Array(await picture(96, 96))));
    await say('https://lh3.googleusercontent.com/a/photo=s96-c');
    const res = await take();
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(String(ask.mock.calls[0][0])).toBe(
      'https://lh3.googleusercontent.com/a/photo=s512-c',
    );
    expect(res.body.data.avatar).toMatch(/^avatars\//);
    ask.mockRestore();
  });

  it('who leaves takes both photos along: no file stays', async () => {
    const id = await player();
    await setPhoto(id);
    const { user: person } = (
      await t.api().get(`/rest/players/${id}`).set(auth())
    ).body.data;
    const before = files();
    await t
      .model('Player')
      .updateOne(
        { _id: id },
        { $set: { tagIds: [new mongoose.Types.ObjectId()] } },
      );

    await t.api().post(`/rest/players/${id}/anonymize`).set(auth());

    expect(files()).toBe(before - 4);
    const stored = await t.model('Player').findById(id).lean();
    expect(stored).not.toHaveProperty('photo');
    expect(stored).not.toHaveProperty('tagIds');
    expect(person.id).toBeDefined();
  });
});
