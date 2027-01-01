// The publication of a game stores its forecast by the previous season and the games of its own
// before it; a game that appears or goes changes the ones after it (S10.148, S10.236, GLOSSARY)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  confirmTwice,
  createPlayers,
  gameBody,
  gameOrder,
  postGame,
  revokeGame,
  withGoalkeepers,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: the forecast of a published game', () => {
  let t: TestApp;
  let ids: [string, string];
  let firstId: string;
  let secondId: string;

  const forecastOf = async (id: string) =>
    (await t.api().get(`/rest/games/${id}`)).body.data.metadata?.forecast;
  const migrate = async (name: string) => {
    const res = await t
      .api()
      .post(`/rest/migrations/${name}`)
      .set('Authorization', bearer(t))
      .send({ apply: true });
    expect(res.status).toBe(201);
    return res.body.data;
  };

  beforeAll(async () => {
    t = await createTestApp();
    ids = (await createPlayers(t, 2)).map(p => p.id) as [string, string];
  });
  afterAll(() => t.close());

  it('a draft and a game on review have no forecast', async () => {
    const created = await postGame(
      t,
      gameBody(ids, { season: 2026, number: 1, status: 'draft' }),
    );
    expect(created.body.data.metadata.forecast).toBeUndefined();
    firstId = created.body.data.id;

    const review = await t
      .api()
      .post(`/rest/games/${firstId}/confirm`)
      .set('Authorization', bearer(t));
    expect(review.body.data.status).toBe('review');
    expect(review.body.data.metadata.forecast).toBeUndefined();
  });

  it('the first game of the league is 50/50 and does not know its own result', async () => {
    // The vote of the admin is there already: only the second one is counted
    await t
      .model('Game')
      .updateOne(
        { _id: firstId },
        { $set: { status: 'draft', confirmations: [] } },
      );
    const published = await confirmTwice(t, firstId);

    expect(published.body.data.status).toBe('published');
    // 2:1 — one point of difference on the scale of 8
    expect(published.body.data.metadata.forecast).toEqual({
      ancient: {
        expected: [50, 50],
        real: [53, 47],
        points: { expected: [0, 0], real: [2, 1] },
      },
      winnerExpected: 50,
    });
  });

  it('the next game knows the games before it', async () => {
    const res = await postGame(t, gameBody(ids, { season: 2026, number: 2 }));
    secondId = res.body.data.id;

    // (2 − 1) / (1 + 5) of a point more is expected of the first team
    expect(await forecastOf(secondId)).toMatchObject({
      ancient: {
        expected: [51, 49],
        real: [53, 47],
        points: { expected: [1.6, 1.4], real: [2, 1] },
        squads: { goals: [1.6, 1.4], plusMinus: [0.17, -0.17] },
      },
      winnerExpected: 51,
    });
  });

  it('?upsets=1 gives the games won against the forecast, for everybody (S10.238)', async () => {
    const numbers = async (query: string) => {
      const res = await t.api().get(`/rest/games?season=2026${query}`);
      expect(res.status).toBe(200);
      return (res.body.data as { number: number }[]).map(g => g.number);
    };
    const expected = (value: number) =>
      t
        .model('Game')
        .updateOne(
          { _id: secondId },
          { $set: { 'metadata.forecast.winnerExpected': value } },
        );
    expect(await numbers('')).toEqual([1, 2]);
    expect(await numbers('&upsets=1')).toEqual([]);
    await expected(37);
    expect(await numbers('&upsets=1')).toEqual([2]);
    await expected(38);
    expect(await numbers('&upsets=1')).toEqual([]);
    await expected(51);
    const wrong = await t.api().get('/rest/games?upsets=yes');
    expect(wrong.status).toBe(400);
  });

  it('a recalculation of the metadata does not change the snapshot', async () => {
    const first = await forecastOf(firstId);
    const second = await forecastOf(secondId);
    // An old rule left other metadata: the recalculation writes the game again
    await t
      .model('Game')
      .updateOne(
        { _id: { $in: [firstId, secondId] } },
        { $set: { 'metadata.totalGoals': 99 } },
      );

    const report = await migrate('recalculate-games');

    expect(report.gamesChanged).toBe(1);
    expect(await forecastOf(firstId)).toEqual(first);
    expect(await forecastOf(secondId)).toEqual(second);
    expect((await migrate('recalculate-games')).gamesChanged).toBe(0);
  });

  it('a revoked game loses the forecast, a new publication counts it without the game itself', async () => {
    const revoked = await revokeGame(t, firstId);
    expect(revoked.body.data.metadata.forecast).toBeUndefined();
    // The second game stays published and does not know the first one any more
    expect((await forecastOf(secondId)).ancient.expected).toEqual([50, 50]);

    await confirmTwice(t, firstId);

    // Published after the second, yet played before it: each knows only the games before
    expect((await forecastOf(firstId)).ancient.expected).toEqual([50, 50]);
    expect((await forecastOf(secondId)).ancient.expected).toEqual([51, 49]);
  });

  it('from S26/27 both scoring systems are in it', async () => {
    const res = await postGame(
      t,
      withGoalkeepers(
        gameBody(ids, {
          number: 3,
          season: 2027,
          halfTimeAfter: 1,
          events: gameOrder(ids),
        }),
      ),
    );
    expect(res.body.data?.status, JSON.stringify(res.body)).toBe('published');

    const forecast = await forecastOf(res.body.data.id);
    // The two games of the previous season count
    expect(forecast.ancient.expected).toEqual([51, 49]);
    // No game of the positional system before it
    expect(forecast.positional.expected).toEqual([50, 50]);
    expect(forecast.positional.real[0]).toBeGreaterThan(50);
  });
});
