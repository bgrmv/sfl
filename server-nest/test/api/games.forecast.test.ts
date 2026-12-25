// The publication of a game stores its forecast by the careers before it; nothing changes the
// snapshot later (S10.148, GLOSSARY: Прогноз)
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
      gameBody(ids, { number: 1, status: 'draft' }),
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
      ancient: { expected: [50, 50], real: [53, 47] },
    });
  });

  it('the next game knows the games before it', async () => {
    const res = await postGame(t, gameBody(ids, { number: 2 }));
    secondId = res.body.data.id;

    // (2 − 1) / (1 + 5) of a point more is expected of the first team
    expect(await forecastOf(secondId)).toEqual({
      ancient: { expected: [51, 49], real: [53, 47] },
    });
  });

  it('later games and a recalculation of the metadata do not change the snapshot', async () => {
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
    await revokeGame(t, secondId);

    await confirmTwice(t, secondId);

    // Nobody has a career again: the careers have lost both games
    expect((await forecastOf(secondId)).ancient.expected).toEqual([50, 50]);
  });

  it('from S26/27 both scoring systems are in it', async () => {
    const res = await postGame(
      t,
      withGoalkeepers(
        gameBody(ids, {
          number: 3,
          season: 2027,
          playedAt: '2027-01-16T10:00:00.000Z',
          halfTimeAfter: 1,
          events: gameOrder(ids),
        }),
      ),
    );
    expect(res.body.data?.status, JSON.stringify(res.body)).toBe('published');

    const forecast = await forecastOf(res.body.data.id);
    expect(forecast.ancient.expected).toEqual([51, 49]);
    // No game of the positional system before it
    expect(forecast.positional.expected).toEqual([50, 50]);
    expect(forecast.positional.real[0]).toBeGreaterThan(50);
  });
});
