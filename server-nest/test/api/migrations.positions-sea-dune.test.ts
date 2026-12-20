// S10.113, ADR 0032: the old directions LB…RF become sides of the pitch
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
  players: Record<string, number>;
  statisticRows: Record<string, number>;
  games: number;
  unknown: string[];
  playersChanged: number;
  gamesChanged: number;
}

describe('API: POST /migrations/positions-sea-dune', () => {
  let t: TestApp;
  let ids: string[];

  const run = async (body?: Record<string, unknown>): Promise<Report> => {
    const res = await t
      .api()
      .post('/rest/migrations/positions-sea-dune')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data as Report;
  };
  const details = async () =>
    ((await t.model('Game').collection.findOne<any>({})) as any).statistics.map(
      (s: any) => s.positionDetail ?? null,
    );

  beforeAll(async () => {
    t = await createTestApp();
    ids = (await createPlayers(t, 6)).map(p => p.id);

    // The old form, written raw: the model no longer accepts the old codes
    const players = t.model('Player').collection;
    const all = await players.find({}).toArray();
    await players.updateOne(
      { _id: all[0]._id },
      { $set: { position: 'DEF', positionDetail: 'LB' } },
    );
    await players.updateOne(
      { _id: all[1]._id },
      { $set: { position: 'MID', positionDetail: 'DM' } },
    );
    await t.model('Game').collection.insertOne({
      ...gameBody([ids[0], ids[1]], { number: 1 }),
      teams: [TEAM_WHITE, TEAM_RED],
      statistics: [
        stat(ids[0], TEAM_WHITE.id, {
          isCaptain: true,
          position: 'DEF',
          positionDetail: 'LB',
        }),
        stat(ids[1], TEAM_RED.id, { isCaptain: true, position: 'GK' }),
        stat(ids[2], TEAM_RED.id, { position: 'MID', positionDetail: 'DM' }),
        stat(ids[3], TEAM_RED.id, { position: 'MID', positionDetail: 'AM' }),
        stat(ids[4], TEAM_WHITE.id, { position: 'FWD', positionDetail: 'RF' }),
        stat(ids[5], TEAM_WHITE.id, { position: 'FWD', positionDetail: 'CF' }),
      ],
      metadata: {},
    });
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run counts each old code and changes nothing', async () => {
    const report = await run();
    expect(report).toMatchObject({
      applied: false,
      players: { LB: 1, DM: 1 },
      statisticRows: { LB: 1, DM: 1, AM: 1, RF: 1, CF: 1 },
      games: 1,
      unknown: [],
      playersChanged: 0,
      gamesChanged: 0,
    });
    expect(await details()).toEqual(['LB', null, 'DM', 'AM', 'RF', 'CF']);
  });

  it('apply moves left to the sea, right to the dune, DM to hold, AM to attack', async () => {
    const report = await run({ apply: true });
    expect(report).toMatchObject({
      applied: true,
      playersChanged: 2,
      gamesChanged: 1,
    });
    expect(await details()).toEqual([
      'SEA',
      null,
      'HOLD',
      'ATTACK',
      'DUNE',
      'CENTER',
    ]);
    const players = await t
      .model('Player')
      .collection.find({ positionDetail: { $exists: true } })
      .toArray();
    expect(players.map(p => p.positionDetail).sort()).toEqual(['HOLD', 'SEA']);
  });

  it('is idempotent: the second run finds nothing', async () => {
    const report = await run({ apply: true });
    expect(report).toMatchObject({
      players: {},
      statisticRows: {},
      games: 0,
      unknown: [],
      playersChanged: 0,
      gamesChanged: 0,
    });
  });

  it('counts a value it does not know and leaves it as it is', async () => {
    await t
      .model('Game')
      .collection.updateOne(
        {},
        { $set: { 'statistics.1.positionDetail': 'XX' } },
      );
    const report = await run({ apply: true });
    expect(report.unknown).toEqual(['XX']);
    expect((await details())[1]).toBe('XX');
  });

  it('the ledger notes the applied runs', async () => {
    const res = await t
      .api()
      .get('/rest/migrations/status')
      .set('Authorization', bearer(t));
    const entry = (res.body.data as any[]).find(
      m => m.name === 'positions-sea-dune',
    );
    expect(entry).toMatchObject({ kind: 'once', applied: true, runs: 3 });
  });

  it('rejects an unknown key (a typo is not a silent dry run)', async () => {
    const res = await t
      .api()
      .post('/rest/migrations/positions-sea-dune')
      .set('Authorization', bearer(t))
      .send({ aply: true });
    expect(res.status).toBe(400);
  });
});
