// S10.107, ADR 0031: rows saved before the halves get both halves in their position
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

interface Report {
  applied: boolean;
  games: number;
  statisticRows: number;
  gamesChanged: number;
}

describe('API: POST /migrations/split-positions-by-half', () => {
  let t: TestApp;
  let ids: string[];

  const run = async (body?: Record<string, unknown>): Promise<Report> => {
    const res = await t
      .api()
      .post('/rest/migrations/split-positions-by-half')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data as Report;
  };
  const rows = async (number: number) =>
    ((await t.model('Game').collection.findOne<any>({ number })) as any)
      .statistics;

  beforeAll(async () => {
    t = await createTestApp();
    ids = (await createPlayers(t, 4)).map(p => p.id);
    const games = t.model('Game').collection;
    // The old form, written raw: no halves
    await games.insertOne({
      ...gameBody([ids[0], ids[1]], { number: 1 }),
      statistics: [
        stat(ids[0], TEAM_WHITE.id, {
          isCaptain: true,
          position: 'DEF',
          positionDetail: 'SEA',
        }),
        stat(ids[1], TEAM_RED.id, { isCaptain: true, position: 'GK' }),
        // A dual player of an old season: both halves in each row
        stat(ids[2], TEAM_WHITE.id, { isDual: true, position: 'MID' }),
        stat(ids[2], TEAM_RED.id, { isDual: true, position: 'MID' }),
      ],
      metadata: {},
    });
    // A game that has its halves already: not touched
    await games.insertOne({
      ...gameBody([ids[0], ids[1]], { number: 2 }),
      statistics: [
        stat(ids[0], TEAM_WHITE.id, {
          isCaptain: true,
          position: 'DEF',
          halves: [{ position: 'DEF', positionDetail: null }, null],
          injuredInHalf: 2,
        }),
        stat(ids[1], TEAM_RED.id, {
          isCaptain: true,
          position: 'GK',
          halves: [
            { position: 'GK', positionDetail: null },
            { position: 'MID', positionDetail: null },
          ],
        }),
      ],
      metadata: {},
    });
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run counts the rows without halves and changes nothing', async () => {
    expect(await run()).toEqual({
      applied: false,
      games: 1,
      statisticRows: 4,
      gamesChanged: 0,
    });
    expect((await rows(1))[0].halves).toBeUndefined();
  });

  it('apply puts the position of the row in both halves', async () => {
    expect(await run({ apply: true })).toMatchObject({ gamesChanged: 1 });
    const [def, gk, dualWhite, dualRed] = await rows(1);
    expect(def.halves).toEqual([
      { position: 'DEF', positionDetail: 'SEA' },
      { position: 'DEF', positionDetail: 'SEA' },
    ]);
    expect(def.injuredInHalf).toBeNull();
    expect(gk.halves).toEqual([
      { position: 'GK', positionDetail: null },
      { position: 'GK', positionDetail: null },
    ]);
    expect(dualWhite.halves).toEqual(dualRed.halves);
  });

  it('leaves a row with halves as it is', async () => {
    const [def, gk] = await rows(2);
    expect(def.halves).toEqual([
      { position: 'DEF', positionDetail: null },
      null,
    ]);
    expect(def.injuredInHalf).toBe(2);
    expect(gk.halves[1]).toEqual({ position: 'MID', positionDetail: null });
  });

  it('is idempotent: the second run finds nothing', async () => {
    expect(await run({ apply: true })).toEqual({
      applied: true,
      games: 0,
      statisticRows: 0,
      gamesChanged: 0,
    });
  });

  it('the ledger notes the applied runs', async () => {
    const res = await t
      .api()
      .get('/rest/migrations/status')
      .set('Authorization', bearer(t));
    const entry = (res.body.data as any[]).find(
      m => m.name === 'split-positions-by-half',
    );
    expect(entry).toMatchObject({ kind: 'once', applied: true, runs: 2 });
  });
});
