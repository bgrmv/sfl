// MVP medals from the season S26/27 (S10.101, GLOSSARY: MVP): kept with the game, counted for
// the player apart and as an MVP.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  confirmTwice,
  createPlayers,
  gameBody,
  gameOrder,
  withGoalkeepers,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: MVP medals', () => {
  let t: TestApp;
  let ids: [string, string];

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
  });
  afterAll(() => t.close());

  const withMedals = (
    season: number,
    places: (number | null)[],
    number: number,
  ) => {
    // A game S26/27 is published with the half-time divider (S10.104)
    const body = withGoalkeepers(
      gameBody(ids, {
        number,
        status: 'draft',
        season,
        halfTimeAfter: 1,
        events: gameOrder(ids),
      }),
    ) as {
      statistics: Record<string, unknown>[];
      playedAt: string;
    };
    body.statistics = body.statistics.map((s, i) => ({
      ...s,
      mvpPlace: places[i],
    }));
    return body;
  };

  it('a game of S26/27 keeps the medals; a medal makes the player MVP', async () => {
    const res = await t
      .api()
      .post('/rest/games')
      .set('Authorization', bearer(t))
      .send(withMedals(2027, [1, 3], 1));

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const rows = res.body.data.statistics;
    expect(rows.map((r: { mvpPlace: number }) => r.mvpPlace)).toEqual([1, 3]);
    expect(rows.every((r: { isMVP: boolean }) => r.isMVP)).toBe(true);
    expect(res.body.data.metadata.mvpGoldIds).toEqual([ids[0]]);
    expect(res.body.data.metadata.mvpBronzeIds).toEqual([ids[1]]);

    await confirmTwice(t, res.body.data.id);
    const player = await t
      .api()
      .get(`/rest/players/${ids[0]}`)
      .set('Authorization', bearer(t));
    expect(player.body.data.metadata.bySeason['2027']).toMatchObject({
      totalMvp: 1,
      totalMvpGold: 1,
      totalMvpSilver: 0,
      totalMvpBronze: 0,
    });
    expect(player.body.data.metadata.byCareer).toMatchObject({
      totalMvpGold: 1,
    });
  });

  it('refuses a medal before S26/27 and the same medal for two players', async () => {
    const early = await t
      .api()
      .post('/rest/games')
      .set('Authorization', bearer(t))
      .send(withMedals(2026, [1, null], 2));
    expect(early.status).toBe(400);

    const twice = await t
      .api()
      .post('/rest/games')
      .set('Authorization', bearer(t))
      .send(withMedals(2027, [2, 2], 3));
    expect(twice.status).toBe(400);
  });
});
