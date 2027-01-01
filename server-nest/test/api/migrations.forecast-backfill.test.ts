// S10.148: the published games of before get the forecast they would have got at the publication
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  gameBody,
  postGame,
  withOrder,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: POST /migrations/forecast-backfill', () => {
  let t: TestApp;
  /** Game id → the forecast the publication stored. */
  let published: Map<string, unknown>;

  const run = async (body: Record<string, unknown> = {}) => {
    const res = await t
      .api()
      .post('/rest/migrations/forecast-backfill')
      .set('Authorization', bearer(t))
      .send(body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data;
  };
  const games = async () =>
    await t.model('Game').find().sort({ season: 1, number: 1 }).lean<any[]>();

  beforeAll(async () => {
    t = await createTestApp();
    const [a, b, c] = (await createPlayers(t, 3)).map(p => p.id);
    // Published in the order they were played, over two seasons, with other rivals
    const played: [number, number, [string, string]][] = [
      [2024, 1, [a, b]],
      [2024, 2, [a, c]],
      [2024, 3, [c, b]],
      [2025, 1, [b, a]],
      [2025, 2, [a, b]],
    ];
    for (const [season, number, ids] of played) {
      // The first of a pair makes more goals with every game: the careers grow apart
      const goals = number * 4 + (season - 2024) * 6;
      const body = gameBody(ids, { season, number });
      body.statistics[0].goalsByFoot = goals;
      const res = await postGame(t, withOrder(body));
      expect(res.body.data.status).toBe('published');
    }
    await postGame(t, gameBody([a, b], { number: 9, status: 'draft' }));
    published = new Map(
      (await games())
        .filter(g => g.status === 'published')
        .map(g => [String(g._id), g.metadata.forecast]),
    );
    expect(new Set([...published.values()].map(f => JSON.stringify(f))).size)
      // The careers differ, or the test proves nothing
      .toBeGreaterThan(2);
    await t
      .model('Game')
      .collection.updateMany({}, { $unset: { 'metadata.forecast': '' } });
  });
  afterAll(() => t.close());

  it('a dry run counts the games without a forecast and writes nothing', async () => {
    expect(await run()).toEqual({
      applied: false,
      games: 5,
      missing: 5,
      gamesChanged: 0,
      skipped: [],
    });
    expect((await games()).some(g => g.metadata?.forecast)).toBe(false);
  });

  it('apply gives each game the forecast its publication would have stored', async () => {
    const before = await games();

    expect(await run({ apply: true })).toMatchObject({
      applied: true,
      gamesChanged: 5,
    });

    for (const game of await games()) {
      expect(game.metadata.forecast).toEqual(published.get(String(game._id)));
    }
    // Nothing else of a game changes, its dates neither
    const rest = (list: any[]) =>
      list.map(({ metadata: { forecast: _forecast, ...metadata }, ...g }) => ({
        ...g,
        metadata,
      }));
    expect(rest(await games())).toEqual(rest(before));
  });

  it('is idempotent and never rewrites a stored forecast', async () => {
    const own = { ancient: { expected: [70, 30], real: [53, 47] } };
    const [first] = await games();
    await t
      .model('Game')
      .collection.updateOne(
        { _id: first._id },
        { $set: { 'metadata.forecast': own } },
      );

    expect(await run({ apply: true })).toMatchObject({
      missing: 0,
      gamesChanged: 0,
    });
    expect((await games())[0].metadata.forecast).toEqual(own);
  });

  it('a published game without calculated metadata is named, not counted', async () => {
    const [first] = await games();
    await t
      .model('Game')
      .collection.updateOne({ _id: first._id }, { $set: { metadata: {} } });

    const report = await run();

    expect(report.skipped).toEqual([
      { gameId: String(first._id), season: 2024, number: 1 },
    ]);
  });

  it('recalculate-forecasts (S10.236): a dry run names the other ones, apply writes the rule of today', async () => {
    const migrate = async (body: Record<string, unknown> = {}) => {
      const res = await t
        .api()
        .post('/rest/migrations/recalculate-forecasts')
        .set('Authorization', bearer(t))
        .send(body);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      return res.body.data;
    };
    await t
      .model('Game')
      .collection.updateOne(
        { season: 2024, number: 2 },
        { $set: { 'metadata.forecast': { ancient: {} } } },
      );
    await t
      .model('Game')
      .collection.updateOne(
        { season: 2025, number: 1 },
        { $unset: { 'metadata.forecast': '' } },
      );

    const dry = await migrate();
    expect(dry).toMatchObject({
      applied: false,
      games: 5,
      missing: 1,
      gamesChanged: 0,
    });
    expect(dry.outdated).toBeGreaterThan(0);
    const done = await migrate({ apply: true });
    expect(done.gamesChanged).toBe(done.missing + done.outdated);
    const given = (await games())
      .map(g => g.metadata?.forecast?.winnerExpected)
      .filter(w => w !== undefined);
    const upTo = (max: number) => given.filter(w => w <= max).length;
    for (const report of [dry, done])
      expect(report).toMatchObject({
        won: given.length,
        upsets: upTo(37),
        upTo40: upTo(40),
        upTo45: upTo(45),
      });
    expect(await migrate({ apply: true })).toMatchObject({
      missing: 0,
      outdated: 0,
      gamesChanged: 0,
    });
  });

  it('is in the ledger', async () => {
    const res = await t
      .api()
      .get('/rest/migrations/status')
      .set('Authorization', bearer(t));
    expect(
      res.body.data.find((m: any) => m.name === 'forecast-backfill'),
    ).toMatchObject({ applied: true, kind: 'once' });
  });
});
