// S13.15: requests that come at the same time do not lose the data of a game.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  editor,
  gameBody,
  lockGame,
  moderator,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: a game saved at the same time (S13.15)', () => {
  let t: TestApp;
  let ids: [string, string];
  let number = 0;

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
  });
  afterAll(() => t.close());

  const admin = () => ({ Authorization: bearer(t) });
  const body = (note = '') =>
    gameBody(ids, { number, status: 'draft', kornatovskyNote: note });
  const create = (headers = admin()) =>
    t.api().post('/rest/games').set(headers).send(body());
  const draft = async (headers = admin()) => {
    number += 1;
    const res = await create(headers);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data.id as string;
  };
  const stored = (id: string) => t.model('Game').findById(id).lean();
  const save = (method: 'put' | 'patch', id: string, note: string) =>
    t
      .api()
      [method](`/rest/games/${id}`)
      .set(admin())
      .send(method === 'patch' ? { ...body(note), id } : body(note));
  const confirm = (id: string, auth: string) =>
    t.api().post(`/rest/games/${id}/confirm`).set('Authorization', auth);

  it.each(['put', 'patch'] as const)(
    'two saves (%s) of one version: the second gets 412 and overwrites nothing',
    async method => {
      for (let round = 0; round < 4; round++) {
        const id = await draft();
        await lockGame(t, id);
        const { version = 1 } = await stored(id);

        const notes = ['one', 'two'];
        const answers = await Promise.all(
          notes.map(note =>
            save(method, id, note).set('If-Match', String(version)),
          ),
        );

        expect(answers.map(r => r.status).sort()).toEqual([200, 412]);
        const winner = notes[answers.findIndex(r => r.status === 200)];
        const game = await stored(id);
        expect(game.kornatovskyNote).toBe(winner);
        expect(game.version).toBe(version + 1);
      }
    },
  );

  it.each(['put', 'patch'] as const)(
    'a save (%s) at the moment of the publication does not change the published game',
    async method => {
      for (let round = 0; round < 4; round++) {
        const id = await draft();
        await confirm(id, bearer(t));
        await lockGame(t, id);

        const [saved] = await Promise.all([
          save(method, id, 'late'),
          confirm(id, moderator(t)),
        ]);

        const game = await stored(id);
        // Either the save came first and the checker voted for it, or it was refused
        expect(game.status).toBe('published');
        expect(game.confirmations).toHaveLength(2);
        expect(game.kornatovskyNote).toBe(saved.status === 200 ? 'late' : '');
      }
    },
  );

  it('PUT keeps who created the game, when, and why it was revoked', async () => {
    const id = await draft({ Authorization: editor(t) });
    await confirm(id, editor(t));
    await confirm(id, moderator(t));
    await t
      .api()
      .post(`/rest/games/${id}/revoke`)
      .set(admin())
      .send({ reason: 'The score was wrong' });
    const before = await stored(id);
    await lockGame(t, id);

    expect((await save('put', id, 'fixed')).status).toBe(200);

    const after = await stored(id);
    expect(after.createdBy).toBe(before.createdBy);
    expect(after.createdAt).toEqual(before.createdAt);
    expect(after.revoked).toMatchObject({ reason: 'The score was wrong' });
  });

  it('two games of one number at once: the second gets 409', async () => {
    for (let round = 0; round < 4; round++) {
      number += 1;
      const answers = await Promise.all([create(), create()]);
      expect(answers.map(r => r.status).sort()).toEqual([201, 409]);
      expect(await t.model('Game').countDocuments({ number })).toBe(1);
    }
  });
});
