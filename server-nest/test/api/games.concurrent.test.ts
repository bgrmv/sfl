// S13.15: requests that come at the same time do not lose the data of a game.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  bearer,
  createPlayers,
  editor,
  gameBody,
  lockGame,
  moderator,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';
import { GamesService } from '../../src/entities/games/games.service';
import { PlayerMetadataService } from '../../src/entities/statistics';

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

  describe('a published game is never overwritten (S8.31)', () => {
    /** The private check of `update` and `replace`, to stop between it and the write. */
    type Check = { assertEditable: (...args: unknown[]) => Promise<unknown> };
    const service = () => t.app.get(GamesService) as unknown as Check;
    const onReview = async () => {
      const id = await draft();
      await confirm(id, bearer(t));
      await lockGame(t, id);
      return id;
    };

    it.each(['put', 'patch'] as const)(
      'a save (%s) checked before the publication and written after it gets 409',
      async method => {
        const id = await onReview();
        const check = service().assertEditable.bind(service());
        let published: Record<string, unknown> | null = null;
        const spy = vi
          .spyOn(service(), 'assertEditable')
          .mockImplementation(async (...args) => {
            const game = await check(...args);
            if (!published) {
              expect((await confirm(id, moderator(t))).status).toBe(201);
              published = await stored(id);
            }
            return game;
          });

        const saved = await save(method, id, 'late');

        // The conflict runs the whole body again, the check too
        expect(spy).toHaveBeenCalledTimes(2);
        spy.mockRestore();
        expect(saved.status).toBe(409);
        expect(published).toMatchObject({ status: 'published' });
        expect(await stored(id)).toEqual(published);
      },
    );

    it.each(['put', 'patch'] as const)(
      'the write itself (%s) refuses a published game when the check saw an old one',
      async method => {
        const id = await onReview();
        const seen = await t.model('Game').findById(id).exec();
        await confirm(id, moderator(t));
        const published = await stored(id);
        const spy = vi
          .spyOn(service(), 'assertEditable')
          .mockResolvedValue(seen);

        const saved = await save(method, id, 'late');

        spy.mockRestore();
        expect(saved.status).toBe(409);
        expect(await stored(id)).toEqual(published);
      },
    );

    it.each(['put', 'patch'] as const)(
      'the write itself (%s) refuses a version that is not the checked one',
      async method => {
        const id = await onReview();
        const seen = await t.model('Game').findById(id).exec();
        expect((await save('put', id, 'first')).status).toBe(200);
        const first = await stored(id);
        const spy = vi
          .spyOn(service(), 'assertEditable')
          .mockResolvedValue(seen);

        const saved = await save(method, id, 'second');

        spy.mockRestore();
        expect(saved.status).toBe(409);
        expect(await stored(id)).toEqual(first);
      },
    );

    it.each(['put', 'patch'] as const)(
      'a game saved before the versions (%s) is still editable',
      async method => {
        const id = await onReview();
        await t
          .model('Game')
          .collection.updateOne(
            { _id: (await stored(id))._id },
            { $unset: { version: '' } },
          );

        expect((await save(method, id, 'old')).status).toBe(200);
        expect((await stored(id)).kornatovskyNote).toBe('old');
      },
    );

    it('a vote that does not publish keeps the lease, the publication ends it', async () => {
      const id = await draft();
      await lockGame(t, id);

      await confirm(id, bearer(t));
      expect((await stored(id)).lock).toMatchObject({ name: 'Admin' });

      const published = await confirm(id, moderator(t));
      expect(published.body.data.status).toBe('published');
      expect((await stored(id)).lock).toBeNull();
      expect((await save('put', id, 'late')).status).toBe(409);
    });

    it('a vote taken back keeps the lease of the one who edits', async () => {
      const id = await onReview();

      const res = await t
        .api()
        .delete(`/rest/games/${id}/confirm`)
        .set(admin());

      expect(res.status).toBe(200);
      expect((await stored(id)).lock).toMatchObject({ name: 'Admin' });
      expect((await save('put', id, 'goes on')).status).toBe(200);
    });

    it('a published game taken back twice at once leaves the statistics once', async () => {
      const total = async () =>
        (await t.model('Player').findById(ids[0]).lean()).metadata?.bySeason?.[
          '2024'
        ]?.totalGames ?? 0;
      for (let round = 0; round < 4; round++) {
        const id = await draft();
        await confirm(id, bearer(t));
        const before = await total();
        await confirm(id, moderator(t));
        expect(await total()).toBe(before + 1);

        await Promise.all([
          t
            .api()
            .delete(`/rest/games/${id}/confirm`)
            .set('Authorization', moderator(t)),
          t
            .api()
            .post(`/rest/games/${id}/revoke`)
            .set(admin())
            .send({ reason: 'The score was wrong' }),
        ]);

        expect((await stored(id)).status).not.toBe('published');
        expect(await total()).toBe(before);
      }
    });

    it('the statistics subtract the game as it was in the transaction, not before it', async () => {
      const id = await onReview();
      const check = service().assertEditable.bind(service());
      const change = vi.spyOn(
        t.app.get(PlayerMetadataService),
        'applyGameChange',
      );
      let first = true;
      const spy = vi
        .spyOn(service(), 'assertEditable')
        .mockImplementation(async (...args) => {
          const game = await check(...args);
          if (first) {
            first = false;
            // Published and taken back meanwhile: the save goes on with a new read
            await confirm(id, moderator(t));
            await t
              .api()
              .delete(`/rest/games/${id}/confirm`)
              .set('Authorization', moderator(t));
            await lockGame(t, id);
            change.mockClear();
          }
          return game;
        });

      const saved = await save('put', id, 'after');

      spy.mockRestore();
      expect(saved.status).toBe(200);
      const calls = change.mock.calls.map(([c]) => c.before?.status);
      const sessions = change.mock.calls.map(([, session]) => session);
      change.mockRestore();
      expect(calls).toEqual(['review']);
      expect(sessions[0]).toBeDefined();
      expect(
        await t.app.get(PlayerMetadataService).verifySeason(2024),
      ).toMatchObject({ differences: [] });
    });
  });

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
