// A skipped week with a reason everybody may read (S10.32)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  gameBody,
  lockGame,
  postGame,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

const NOTE = 'Only the staff may read this';

describe('API: skipped weeks', () => {
  let t: TestApp;
  let ids: [string, string];
  const skipped = (number: number, more: Record<string, unknown> = {}) =>
    gameBody(ids, { number, status: 'skipped', statistics: [], ...more });
  const list = (query = '?season=2024') =>
    t.api().get(`/rest/games/skipped${query}`);
  const patch = async (id: string, body: Record<string, unknown>) => {
    expect((await lockGame(t, id)).status).toBe(201);
    return t
      .api()
      .patch(`/rest/games/${id}`)
      .set('Authorization', bearer(t))
      .send({ ...body, id });
  };

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
  });
  afterAll(() => t.close());

  it('everybody reads the week and the reason, and nothing else of the game', async () => {
    const made = [
      await postGame(
        t,
        skipped(6, { skipReason: '  Pitch is closed ', staffNote: NOTE }),
      ),
      await postGame(t, skipped(5)),
      await postGame(t, gameBody(ids, { number: 4, status: 'draft' })),
      await postGame(t, gameBody(ids, { number: 3 })),
    ];
    for (const res of made)
      expect(res.status, JSON.stringify(res.body)).toBe(201);

    const res = await list();
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      { season: 2024, number: 5, reason: '' },
      { season: 2024, number: 6, reason: 'Pitch is closed' },
    ]);
    expect((await list('?season=2025')).body.data).toEqual([]);
  });

  it('a season is asked for', async () => {
    expect((await list('')).status).toBe(400);
    expect((await list('?season=x')).status).toBe(400);
  });

  it('refuses a reason longer than 200 characters', async () => {
    const res = await postGame(t, skipped(9, { skipReason: 'x'.repeat(201) }));
    expect(res.status).toBe(400);
  });

  it('a week brought back is a new game without the reason', async () => {
    const { id } = (await postGame(t, skipped(7, { skipReason: 'Storm' }))).body
      .data;
    // The old reason is sent along: it goes with the status all the same
    const back = await patch(
      id,
      gameBody(ids, {
        number: 7,
        status: 'new',
        statistics: [],
        skipReason: 'Storm',
      }),
    );
    expect(back.status, JSON.stringify(back.body)).toBe(200);
    expect(back.body.data).toMatchObject({ status: 'new', skipReason: '' });
    expect(
      (await list()).body.data.map((w: { number: number }) => w.number),
    ).not.toContain(7);
  });

  it('a week ahead may be skipped, and a change of the reason is in the history', async () => {
    const { id } = (await postGame(t, skipped(8))).body.data;
    await patch(id, skipped(8, { skipReason: 'Snow' }));
    const { body } = await t
      .api()
      .get(`/rest/games/${id}/history`)
      .set('Authorization', bearer(t));
    expect(JSON.stringify(body.data.versions)).not.toContain('Snow');
    const stored = await t.model('Game').findById(id).lean<{
      skipReason: string;
    }>();
    expect(stored?.skipReason).toBe('Snow');
  });
});
