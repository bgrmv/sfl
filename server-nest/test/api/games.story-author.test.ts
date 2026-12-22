// The author of the story of a game is an account of the site (S10.132).
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers, gameBody, lockGame } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: the author of the story of a game', () => {
  let t: TestApp;
  let ids: [string, string];
  let counter = 0;

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
  });
  afterAll(() => t.close());

  const admin = () => ({ Authorization: bearer(t) });
  const user = () => ({ Authorization: `Bearer ${t.userToken}` });

  const person = async (fields: Record<string, unknown>) => {
    const created = await t.model('User').create({ roles: [], ...fields });
    return String(created._id);
  };

  const post = (overrides: Record<string, unknown>) =>
    t
      .api()
      .post('/rest/games')
      .set(admin())
      .send(
        gameBody(ids, { number: ++counter, status: 'draft', ...overrides }),
      );

  const gameOf = async (id: string) =>
    (await t.api().get(`/rest/games/${id}`).set(admin())).body.data;

  it('keeps the account and answers with its name, made from the profile', async () => {
    const ivo = await person({
      name: 'Ivo',
      surname: 'Petrov',
      nickname: 'Ivo11',
    });
    const res = await post({
      description: 'A late winner.',
      storyAuthorId: ivo,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data.storyAuthorId).toBe(ivo);
    expect(res.body.data.storyAuthor).toBe('Ivo P. (Ivo11)');

    // A renamed person is shown by the new name; the list names the author too
    await t
      .model('User')
      .updateOne({ _id: new Types.UUID(ivo) }, { $set: { name: 'Ivan' } });
    expect((await gameOf(res.body.data.id)).storyAuthor).toBe(
      'Ivan P. (Ivo11)',
    );
    const list = await t
      .api()
      .get(`/rest/games?number=${counter}`)
      .set(admin());
    expect(list.body.data[0].storyAuthor).toBe('Ivan P. (Ivo11)');
  });

  it('the nickname of the linked player comes before the nickname of the account', async () => {
    const linked = await person({
      name: 'Ola',
      surname: 'Berg',
      nickname: 'own',
    });
    await t
      .model('Player')
      .updateOne({ _id: ids[0] }, { $set: { user: new Types.UUID(linked) } });
    const { nickname } = await t.model('Player').findById(ids[0]).lean<any>();
    const res = await post({ storyAuthorId: linked });
    expect(res.body.data.storyAuthor).toBe(`Ola B. (${nickname})`);
    await t.model('Player').updateOne({ _id: ids[0] }, { $unset: { user: 1 } });
  });

  it('no author: an empty name; a deleted account: a former user', async () => {
    const none = await post({});
    expect(none.body.data.storyAuthorId).toBeNull();
    expect(none.body.data.storyAuthor).toBe('');

    const gone = await person({ name: 'Gone' });
    const res = await post({ storyAuthorId: gone });
    await t.model('User').deleteOne({ _id: new Types.UUID(gone) });
    expect((await gameOf(res.body.data.id)).storyAuthor).toBe('Former user');
  });

  it('refuses an unknown, a blocked or a nameless account, and text', async () => {
    const blocked = await person({ name: 'Bad', blockedAt: new Date() });
    const nameless = await person({ surname: 'Only' });
    for (const storyAuthorId of [
      '0b0e2a52-5d7e-4d5e-9a3c-2f1d6b7c8e90',
      blocked,
      nameless,
    ]) {
      const res = await post({ storyAuthorId });
      expect(res.status, storyAuthorId).toBe(400);
    }
    expect((await post({ storyAuthorId: 'Ivo' })).status).toBe(400);
  });

  it('a save takes the author away with null', async () => {
    const ivo = await person({ name: 'Ivo' });
    const created = (await post({ storyAuthorId: ivo })).body.data;
    await lockGame(t, created.id);
    const res = await t
      .api()
      .patch(`/rest/games/${created.id}`)
      .set(admin())
      .send({
        ...gameBody(ids, { number: created.number, status: 'draft' }),
        id: created.id,
        storyAuthorId: null,
      });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.storyAuthorId).toBeNull();
    expect(res.body.data.storyAuthor).toBe('');
  });

  it('GET /users/story-authors: accounts that are not blocked and have a name, id and name only', async () => {
    const shown = await person({
      name: 'Zed',
      surname: 'Ray',
      email: 'zed@sfl.test',
    });
    const blocked = await person({ name: 'Blocked', blockedAt: new Date() });
    const nameless = await person({ surname: 'Nobody' });
    const res = await t.api().get('/rest/users/story-authors').set(admin());
    expect(res.status).toBe(200);
    const rows = res.body.data as { id: string; name: string }[];
    expect(rows.find(r => r.id === shown)).toEqual({
      id: shown,
      name: 'Zed R.',
    });
    expect(rows.some(r => r.id === blocked || r.id === nameless)).toBe(false);
    const names = rows.map(r => r.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));

    expect(
      (await t.api().get('/rest/users/story-authors').set(user())).status,
    ).toBe(403);
  });
});
