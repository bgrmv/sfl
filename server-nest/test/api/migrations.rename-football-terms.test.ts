// S10.87: statistics[].passes becomes assists in the games
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  gameBody,
  stat,
  TEAM_RED,
  TEAM_WHITE,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: POST /migrations/rename-football-terms', () => {
  let t: TestApp;

  const run = async (body?: Record<string, unknown>) => {
    const res = await t
      .api()
      .post('/rest/migrations/rename-football-terms')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data as Record<string, unknown>;
  };

  beforeAll(async () => {
    t = await createTestApp();
    const ids = (await createPlayers(t, 3)).map(p => p.id);
    const old = (id: string, team: string, passes: number) => {
      const {
        assists: _a,
        goalsByFoot,
        goalsByOwn,
        isDual,
        ...rest
      } = stat(id, team, {}) as Record<string, any>;
      return {
        ...rest,
        passes,
        goalsByLeg: 1,
        goalsByAuto: 0,
        isTransfer: false,
      };
    };
    await t.model('Game').collection.insertOne({
      ...gameBody([ids[0], ids[1]], { number: 1 }),
      teams: [TEAM_WHITE, TEAM_RED],
      statistics: [
        old(ids[0], TEAM_WHITE.id, 2),
        old(ids[1], TEAM_RED.id, 0),
        old(ids[2], TEAM_RED.id, 1),
      ],
      metadata: {},
    });
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run counts and changes nothing', async () => {
    expect(await run()).toMatchObject({
      applied: false,
      games: 1,
      statisticRows: 3,
      gamesChanged: 0,
    });
    expect(
      await t.model('Game').collection.countDocuments({
        'statistics.goalsByLeg': { $exists: true },
      }),
    ).toBe(1);
  });

  it('apply renames the field in every row and keeps the values', async () => {
    expect(await run({ apply: true })).toMatchObject({
      applied: true,
      gamesChanged: 1,
    });
    const game = await t.model('Game').collection.findOne<any>({});
    expect(game.statistics.map((s: any) => s.assists)).toEqual([2, 0, 1]);
    expect(
      game.statistics.some(
        (s: any) =>
          'passes' in s ||
          'goalsByLeg' in s ||
          'goalsByAuto' in s ||
          'isTransfer' in s,
      ),
    ).toBe(false);
    expect(
      game.statistics.every(
        (s: any) =>
          s.goalsByFoot === 1 && s.goalsByOwn === 0 && s.isDual === false,
      ),
    ).toBe(true);
  });

  it('is idempotent: the second run finds nothing', async () => {
    expect(await run({ apply: true })).toMatchObject({
      games: 0,
      statisticRows: 0,
      gamesChanged: 0,
    });
  });
});
