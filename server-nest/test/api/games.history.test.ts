// The versions of a game and what changed since my last vote (S10.158, GLOSSARY).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  editor,
  gameBody,
  lockGame,
  moderator,
  revokeGame,
  withOrder,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: the history of a game', () => {
  let t: TestApp;
  let ids: [string, string];
  let counter = 0;

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
  });
  afterAll(() => t.close());

  const admin = () => bearer(t);
  const edit = () => editor(t);
  const mod = () => moderator(t);

  /** A draft of the admin; `goals` are the goals by foot of the first player. */
  const bodyWith = (goals: number, over: Record<string, unknown> = {}) => {
    const body = gameBody(ids, { number: counter, status: 'draft', ...over });
    body.statistics[0].goalsByFoot = goals;
    // The half-time stays where it is: only the goals change
    return { ...withOrder(body), halfTimeAfter: 0 };
  };
  const draft = async () => {
    counter++;
    const res = await t
      .api()
      .post('/rest/games')
      .set('Authorization', admin())
      .send(bodyWith(2));
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data.id as string;
  };
  const save = async (
    id: string,
    goals: number,
    who = admin(),
    over: Record<string, unknown> = {},
    method: 'patch' | 'put' = 'patch',
  ) => {
    await t.model('Game').updateOne({ _id: id }, { $set: { lock: null } });
    await t.api().post(`/rest/games/${id}/lock`).set('Authorization', who);
    const res = await t
      .api()
      [method](`/rest/games/${id}`)
      .set('Authorization', who)
      .send({ ...bodyWith(goals, over), ...(method === 'patch' && { id }) });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body.data;
  };
  const confirm = (id: string, who = admin()) =>
    t.api().post(`/rest/games/${id}/confirm`).set('Authorization', who);
  const historyOf = async (id: string, who = admin()) => {
    const res = await t
      .api()
      .get(`/rest/games/${id}/history`)
      .set('Authorization', who);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body.data;
  };
  const goalsLine = (before: number, after: number) =>
    expect.objectContaining({
      field: 'goalsByFoot',
      playerId: ids[0],
      before,
      after,
    });

  /** A change of the goals shows the total and each new goal of the order. */
  const goalsChange = (before: number, after: number) => [
    goalsLine(before, after),
    ...Array.from({ length: after - before }, (_, i) =>
      expect.objectContaining({
        field: 'goal',
        goal: before + i + 1,
        before: null,
      }),
    ),
  ];

  it('a created game has its first version; saves of the same person go on in it', async () => {
    const id = await draft();
    await save(id, 3);
    await save(id, 4, admin(), {}, 'put');

    const history = await historyOf(id);
    expect(history).toMatchObject({ votedFor: null, since: null });
    expect(history.versions).toHaveLength(1);
    expect(history.versions[0]).toMatchObject({
      n: 1,
      name: 'Admin',
      changes: null,
    });
  });

  it('another person begins a version with his changes; a save without changes does not', async () => {
    const id = await draft();
    await save(id, 2, edit());
    expect((await historyOf(id)).versions).toHaveLength(1);

    await save(id, 3, edit(), {}, 'put');
    const { versions } = await historyOf(id);
    expect(versions.map((v: { name: string }) => v.name)).toEqual([
      'Admin',
      'Editor',
    ]);
    expect(versions[1].changes).toEqual(goalsChange(2, 3));
  });

  it('after my vote I see only what changed since it, and who did it', async () => {
    const id = await draft();
    await confirm(id);
    expect(await historyOf(id)).toMatchObject({ votedFor: 1, since: [] });

    await save(id, 3, edit());
    await save(id, 4, edit());
    const mine = await historyOf(id);
    expect(mine.versions).toHaveLength(2);
    expect(mine.since).toEqual(goalsChange(2, 4));
    expect(mine.since[0]).toEqual({
      ...mine.versions[1].changes[0],
      n: 2,
      before: 2,
      after: 4,
    });

    // The new vote moves the point: the old changes are not shown again
    expect((await confirm(id)).status).toBe(201);
    expect(await historyOf(id)).toMatchObject({ votedFor: 2, since: [] });
    // Somebody who has not voted gets the whole history
    expect(await historyOf(id, mod())).toMatchObject({
      votedFor: null,
      since: null,
    });
  });

  it('a vote closes the version: the same person begins a new one', async () => {
    const id = await draft();
    await confirm(id);
    await save(id, 3);
    expect((await historyOf(id)).since).toEqual(goalsChange(2, 3));
  });

  it('the checker who changed the game sends it back; the creator publishes: two steps', async () => {
    const id = await draft();
    await confirm(id);
    const changed = await save(id, 3, edit());
    expect(changed).toMatchObject({ status: 'draft', confirmations: [] });
    expect(changed.returnedBy).toBe(changed.editors[1]);

    // A person who changed nothing still waits for the creator
    expect((await confirm(id, mod())).status).toBe(409);

    const sent = await confirm(id, edit());
    expect(sent.status, JSON.stringify(sent.body)).toBe(201);
    expect(sent.body.data.status).toBe('review');
    expect((await confirm(id, edit())).status).toBe(409);

    const published = await confirm(id);
    expect(published.body.data).toMatchObject({
      status: 'published',
      returnedBy: null,
    });
  });

  it('a new change of the checker takes his vote back', async () => {
    const id = await draft();
    await confirm(id);
    await save(id, 3, edit());
    await confirm(id, edit());
    expect(await save(id, 4, edit())).toMatchObject({
      status: 'draft',
      confirmations: [],
    });
  });

  it('a revoke closes the version too', async () => {
    const id = await draft();
    await confirm(id);
    await confirm(id, mod());
    await revokeGame(t, id);
    await save(id, 3);
    expect((await historyOf(id)).versions).toHaveLength(2);
    expect((await historyOf(id, mod())).since).toEqual(goalsChange(2, 3));
  });

  it('a game saved before the history says so; the first change starts from what it was', async () => {
    const id = await draft();
    await confirm(id);
    await t
      .model('Game')
      .collection.updateMany(
        { number: counter },
        { $unset: { history: '', historyVotes: '', returnedBy: '' } },
      );
    expect(await historyOf(id)).toEqual({
      versions: [],
      votedFor: null,
      since: null,
    });

    await save(id, 3, edit());
    const after = await historyOf(id);
    expect(after.versions[0]).toMatchObject({ n: 1, by: null, name: '' });
    // The vote given before is for the game as it was
    expect(after).toMatchObject({ votedFor: 1, since: goalsChange(2, 3) });
  });

  it('a save cannot forge the history', async () => {
    const id = await draft();
    const forged = {
      history: [{ n: 9, by: 'x', content: {} }],
      historyVotes: [{ accountId: 'x', n: 9 }],
      returnedBy: 'x',
    };
    await save(id, 3, admin(), forged);
    await save(id, 4, admin(), forged, 'put');
    const { versions } = await historyOf(id);
    expect(versions.map((v: { n: number }) => v.n)).toEqual([1]);
    const game = await t.model('Game').findById(id).select('+historyVotes');
    expect(game).toMatchObject({ returnedBy: null });
    expect(game!.toJSON().historyVotes).toEqual([]);
  });

  it('is closed to a guest and a plain user; an unknown game is 404', async () => {
    const id = await draft();
    const path = `/rest/games/${id}/history`;
    expect((await t.api().get(path)).status).toBe(401);
    expect(
      (await t.api().get(path).set('Authorization', `Bearer ${t.userToken}`))
        .status,
    ).toBe(403);
    expect(
      (
        await t
          .api()
          .get('/rest/games/64b7f0f0f0f0f0f0f0f0ffff/history')
          .set('Authorization', admin())
      ).status,
    ).toBe(404);
  });

  it('never comes with the game: not in a save, a vote, a list or a public answer', async () => {
    const id = await draft();
    const saved = await save(id, 3);
    const first = await confirm(id);
    const second = await confirm(id, mod());
    const get = async (path: string, who?: string) => {
      const req = t.api().get(`/rest/${path}`);
      return (await (who ? req.set('Authorization', who) : req)).body.data;
    };
    const locked = await lockGame(t, id).catch(() => null);
    const answers = [
      saved,
      first.body.data,
      second.body.data,
      locked,
      await get(`games/${id}`, admin()),
      await get(`games/${id}`),
      await get(`games/${id}`, `Bearer ${t.userToken}`),
      await get('games?season=2024', admin()),
      await get('games?season=2024'),
      await get(`players/${ids[0]}`),
    ];
    for (const answer of answers) {
      expect(JSON.stringify(answer ?? null)).not.toMatch(/"history|"content"/);
    }
    // Who sent it back is for the staff only
    for (const answer of [answers[5], answers[6]]) {
      expect(answer).not.toHaveProperty('returnedBy');
    }
  });
});
