// S10.88: the forward role FRWD becomes FWD in players and in games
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
  players: number;
  games: number;
  statisticRows: number;
  playersChanged: number;
  gamesChanged: number;
}

describe('API: POST /migrations/migrate-positions', () => {
  let t: TestApp;
  let ids: string[];

  const run = async (body?: Record<string, unknown>): Promise<Report> => {
    const res = await t
      .api()
      .post('/rest/migrations/migrate-positions')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data as Report;
  };

  beforeAll(async () => {
    t = await createTestApp();
    ids = (await createPlayers(t, 3)).map(p => p.id);

    // The old form: FRWD in the player and in the rows of a game; a direction nobody set
    await t
      .model('Player')
      .collection.updateOne(
        { nickname: { $exists: true } },
        { $set: { position: 'FRWD' } },
      );
    await t.model('Game').collection.insertOne({
      ...gameBody([ids[0], ids[1]], { number: 1 }),
      teams: [TEAM_WHITE, TEAM_RED],
      statistics: [
        stat(ids[0], TEAM_WHITE.id, { isCaptain: true, position: 'FRWD' }),
        stat(ids[1], TEAM_RED.id, { isCaptain: true, position: 'GK' }),
        stat(ids[2], TEAM_RED.id, { position: 'FRWD' }),
      ],
      metadata: {},
    });
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run counts and changes nothing', async () => {
    const report = await run();

    expect(report).toMatchObject({
      applied: false,
      players: 1,
      games: 1,
      statisticRows: 2,
      playersChanged: 0,
      gamesChanged: 0,
    });
    expect(
      await t
        .model('Game')
        .collection.countDocuments({ 'statistics.position': 'FRWD' }),
    ).toBe(1);
  });

  it('apply renames FRWD to FWD, leaves the other roles and sets no direction', async () => {
    const report = await run({ apply: true });
    expect(report).toMatchObject({
      applied: true,
      playersChanged: 1,
      gamesChanged: 1,
    });

    const game = await t.model('Game').collection.findOne<any>({});
    expect(game.statistics.map((s: any) => s.position)).toEqual([
      'FWD',
      'GK',
      'FWD',
    ]);
    expect(
      game.statistics.every((s: any) => s.positionDetail === undefined),
    ).toBe(true);
    expect(
      await t.model('Player').collection.countDocuments({ position: 'FWD' }),
    ).toBe(1);
  });

  it('is idempotent: the second run finds nothing', async () => {
    const report = await run({ apply: true });
    expect(report).toMatchObject({
      players: 0,
      games: 0,
      statisticRows: 0,
      playersChanged: 0,
      gamesChanged: 0,
    });
  });

  it('the ledger notes an applied migration, not a dry run', async () => {
    const status = async () => {
      const res = await t
        .api()
        .get('/rest/migrations/status')
        .set('Authorization', bearer(t));
      expect(res.status).toBe(200);
      return res.body.data as any[];
    };
    const entry = async () =>
      (await status()).find(m => m.name === 'migrate-positions');

    // The earlier tests ran a dry run and two applies: only the applies count
    expect(await entry()).toMatchObject({
      kind: 'once',
      applied: true,
      runs: 2,
      lastReport: { applied: true, playersChanged: 0 },
    });
    expect(
      (await status()).find(m => m.name === 'drop-passwords-and-emails'),
    ).toMatchObject({
      applied: false,
      runs: 0,
      lastAppliedAt: null,
    });
    // Counts only: no id, no value
    expect(JSON.stringify(await entry())).not.toContain(ids[0]);
  });

  it('rejects an unknown key (a typo is not a silent dry run)', async () => {
    const res = await t
      .api()
      .post('/rest/migrations/migrate-positions')
      .set('Authorization', bearer(t))
      .send({ aply: true });
    expect(res.status).toBe(400);
  });
});
