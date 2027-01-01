// The captains of a game face to face by the games before it; of a game ahead nothing but the
// captains and the forecast is public (S10.149, GLOSSARY: Очки капитана, Разница капитанов)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { saturdaysOfSeason, seasonOf } from '@sfl/domain';

import {
  bearer,
  createPlayers,
  gameBody,
  lockGame,
  postGame,
  stat,
  TEAM_RED,
  TEAM_WHITE,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

const DAY = 86_400_000;

describe('API: the duel of the captains', () => {
  let t: TestApp;
  let ids: [string, string];
  let others: string[];
  // The second Saturday from now: far enough from midnight in any time zone
  const next = saturdaysOfSeason(seasonOf(new Date(Date.now() + 14 * DAY)))
    .map((day, i) => ({ day, number: i + 1 }))
    .find(({ day }) => day.getTime() > Date.now() + 7 * DAY)!;
  const nextSeason = seasonOf(next.day);

  const duel = async (season: number, number: number) => {
    const res = await t.api().get('/rest/games/duel').query({ season, number });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body.data.duel;
  };
  const upcoming = (over: Record<string, unknown> = {}) =>
    gameBody(ids, {
      season: nextSeason,
      number: next.number,
      playedAt: next.day.toISOString(),
      status: 'draft',
      staffNote: 'a note of the staff',
      ...over,
    });
  const patch = async (id: string, body: Record<string, unknown>) => {
    const res = await t
      .api()
      .patch(`/rest/games/${id}`)
      .set('Authorization', bearer(t))
      .send(body);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  };

  beforeAll(async () => {
    t = await createTestApp();
    const players = (await createPlayers(t, 6)).map(p => p.id);
    ids = [players[0], players[1]];
    others = players.slice(2);
    for (const number of [1, 2, 3])
      expect((await postGame(t, gameBody(ids, { number }))).status).toBe(201);
  });
  afterAll(() => t.close());

  it('the first game of the captains: nothing is known, not zeros', async () => {
    expect(await duel(2024, 1)).toMatchObject({
      upcoming: false,
      captains: [{ playerId: ids[0] }, { playerId: ids[1] }],
      ancient: { a: null, b: null, difference: null, meetings: { games: 0 } },
    });
  });

  it('a played game counts only the games before it, whatever came after', async () => {
    const { ancient, positional } = await duel(2024, 2);
    expect(ancient.a).toMatchObject({
      games: 1,
      points: 2,
      captainPoints: 2,
      won: 1,
    });
    expect(ancient.difference).toBe(1);
    expect(ancient.meetings).toEqual({
      games: 1,
      aWins: 1,
      draws: 0,
      bWins: 0,
    });
    expect(positional).toBeUndefined();
    expect((await duel(2024, 3)).ancient.meetings.games).toBe(2);
  });

  it('no such game: null', async () => {
    expect(await duel(2024, 40)).toBeNull();
  });

  it('a wrong address is a 400', async () => {
    for (const query of [{ season: 2024 }, { season: 'x', number: 1 }])
      expect((await t.api().get('/rest/games/duel').query(query)).status).toBe(
        400,
      );
  });

  it('a draft of a past day stays unknown', async () => {
    const res = await postGame(
      t,
      gameBody(ids, { number: 4, status: 'draft' }),
    );
    expect(res.status).toBe(201);
    expect(await duel(2024, 4)).toBeNull();
  });

  it('a game ahead: the captains by their whole careers, the forecast once there are squads', async () => {
    const res = await postGame(t, upcoming());
    expect(res.status).toBe(201);
    const id = res.body.data.id;

    const alone = await duel(nextSeason, next.number);
    expect(alone.upcoming).toBe(true);
    expect(alone.ancient.meetings.games).toBe(3);
    expect(alone.expected).toBeUndefined();

    await lockGame(t, id);
    await patch(id, {
      ...upcoming(),
      id,
      statistics: [
        ...upcoming().statistics,
        stat(others[0], TEAM_WHITE.id, { position: 'DEF' }),
        stat(others[1], TEAM_RED.id, { position: 'DEF' }),
      ],
    });
    // The games of 2024 are too old for the forecast (S10.236), not for the captains
    expect((await duel(nextSeason, next.number)).expected.ancient).toEqual([
      50, 50,
    ]);
    const move = (from: number, to: number) =>
      t
        .model('Game')
        .collection.updateMany(
          { season: from, status: 'published' },
          { $set: { season: to } },
        );
    await move(2024, nextSeason - 1);
    const full = await duel(nextSeason, next.number);
    await move(nextSeason - 1, 2024);
    expect(full.expected.ancient[0]).toBeGreaterThan(50);
    expect(full.expected.ancient[0] + full.expected.ancient[1]).toBe(100);
    // Nothing else of the draft is told: neither the squads nor the note
    expect(Object.keys(full).sort()).toEqual(
      [
        'ancient',
        'captains',
        'expected',
        'number',
        'playedAt',
        'positional',
        'season',
        'upcoming',
      ].sort(),
    );
    expect(JSON.stringify(full)).not.toContain(others[0]);
    // The game itself stays closed to the public
    expect((await t.api().get(`/rest/games/${id}`)).status).toBe(404);
  });
});
