// The date of a game decides its season and number (S10.82, GLOSSARY «Сезон», «Номер матча»):
// the server refuses a game whose three fields disagree. A game saved before the rule keeps
// what it has until somebody changes one of the three.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  gameBody,
  lockGame,
  postGame,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: a game follows the season calendar (S10.82)', () => {
  let t: TestApp;
  let ids: [string, string];

  beforeAll(async () => {
    t = await createTestApp();
    ids = (await createPlayers(t, 2)).map(p => p.id) as [string, string];
  });
  afterAll(() => t.close());

  const body = (overrides: Record<string, unknown>) =>
    gameBody(ids, { status: 'draft', season: 2026, ...overrides });
  const create = (overrides: Record<string, unknown>) =>
    t
      .api()
      .post('/rest/games')
      .set('Authorization', bearer(t))
      .send(body(overrides));

  // Game 1 of S25/26 is 6 December 2025
  it.each([
    [
      'a Sunday',
      { number: 1, playedAt: '2025-12-07T10:00:00.000Z' },
      'A game is played on a Saturday',
    ],
    [
      'the season of another date',
      { number: 1, playedAt: '2026-12-05T10:00:00.000Z' },
      'This Saturday is game 1 of S26/27',
    ],
    [
      'the number of another week',
      { number: 2, playedAt: '2025-12-06T10:00:00.000Z' },
      'This Saturday is game 1 of S25/26',
    ],
  ])('POST refuses %s with 400', async (_, wrong, message) => {
    const res = await create(wrong);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe(message);
    expect(await t.model('Game').countDocuments({ season: 2026 })).toBe(0);
  });

  it('a skipped week follows the calendar too', async () => {
    const res = await create({
      number: 3,
      status: 'skipped',
      statistics: [],
      playedAt: '2025-12-06T10:00:00.000Z',
    });
    expect(res.status).toBe(400);
  });

  it('PUT and PATCH refuse a mismatch and leave the game as it was', async () => {
    const good = { number: 4, playedAt: '2025-12-27T10:00:00.000Z' };
    const created = await postGame(t, body(good));
    const id: string = created.body.data.id;
    await lockGame(t, id);
    const send = (method: 'put' | 'patch', sent: object) =>
      t
        .api()
        [method](`/rest/games/${id}`)
        .set('Authorization', bearer(t))
        .send({ ...body(sent as Record<string, unknown>), id });

    for (const method of ['put', 'patch'] as const) {
      const res = await send(method, { ...good, number: 5 });
      expect(res.status, method).toBe(400);
      expect(res.body.error.message).toBe('This Saturday is game 4 of S25/26');
    }
    const stored = await t.model('Game').findById(id).lean<{
      number: number;
      version?: number;
    }>();
    expect(stored).toMatchObject({ number: 4 });

    const moved = await send('patch', {
      number: 5,
      playedAt: '2026-01-03T10:00:00.000Z',
    });
    expect(moved.status, JSON.stringify(moved.body)).toBe(200);
  });

  it('a game saved before the rule is edited while its date, season and number stay', async () => {
    const good = { number: 10, playedAt: '2026-02-07T10:00:00.000Z' };
    const created = await postGame(t, body(good));
    const id: string = created.body.data.id;
    const old = { number: 11, playedAt: '2026-02-06T21:00:00.000Z' };
    await t
      .model('Game')
      .updateOne(
        { _id: id },
        { $set: { ...old, playedAt: new Date(old.playedAt) } },
      );
    await lockGame(t, id);
    const put = (overrides: Record<string, unknown>) =>
      t
        .api()
        .put(`/rest/games/${id}`)
        .set('Authorization', bearer(t))
        .send(body(overrides));

    const same = await put({ ...old, description: 'A story' });
    expect(same.status, JSON.stringify(same.body)).toBe(200);
    const patched = await t
      .api()
      .patch(`/rest/games/${id}`)
      .set('Authorization', bearer(t))
      .send({ ...body({ ...old, description: 'Another story' }), id });
    expect(patched.status).toBe(200);

    expect((await put({ ...old, number: 12 })).status).toBe(400);
    expect((await put(good)).status).toBe(200);
  });
});
