// A draft confirmed by its creator goes on review; the votes of others given before are dropped (S10.142)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers, gameBody } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

interface Report {
  applied: boolean;
  games: number;
  gamesChanged: number;
}

const vote = (accountId: string) => ({
  accountId,
  name: accountId,
  at: new Date(),
});

describe('API: POST /migrations/game-review-status', () => {
  let t: TestApp;

  const run = async (body?: Record<string, unknown>): Promise<Report> => {
    const res = await t
      .api()
      .post('/rest/migrations/game-review-status')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data as Report;
  };
  const gameOf = async (number: number) =>
    await t.model('Game').collection.findOne<any>({ number });

  beforeAll(async () => {
    t = await createTestApp();
    const ids = (await createPlayers(t, 2)).map(p => p.id);
    const game = (number: number, extra: Record<string, unknown>) => ({
      ...gameBody(ids, { number }),
      status: 'draft',
      metadata: {},
      ...extra,
    });
    await t
      .model('Game')
      .collection.insertMany([
        game(1, {
          createdBy: 'ann',
          confirmations: [vote('bob'), vote('ann')],
        }),
        game(2, { editors: ['cat'], confirmations: [vote('cat')] }),
        game(3, { createdBy: 'ann', confirmations: [vote('bob')] }),
        game(4, { createdBy: 'ann' }),
        game(5, {
          status: 'published',
          createdBy: 'ann',
          confirmations: [vote('ann'), vote('bob')],
        }),
      ]);
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run counts the drafts confirmed by their creator and changes nothing', async () => {
    expect(await run()).toMatchObject({
      applied: false,
      games: 2,
      gamesChanged: 0,
    });
    expect((await gameOf(1)).status).toBe('draft');
  });

  it('apply puts them on review with the creator vote only, the other games stay', async () => {
    expect(await run({ apply: true })).toMatchObject({
      applied: true,
      gamesChanged: 2,
    });

    const first = await gameOf(1);
    expect(first.status).toBe('review');
    expect(
      first.confirmations.map((c: { accountId: string }) => c.accountId),
    ).toEqual(['ann']);
    // A game older than createdBy: its creator is the first editor
    expect((await gameOf(2)).status).toBe('review');
    expect((await gameOf(3)).status).toBe('draft');
    expect((await gameOf(4)).status).toBe('draft');
    expect((await gameOf(5)).status).toBe('published');
  });

  it('is idempotent', async () => {
    expect(await run({ apply: true })).toMatchObject({
      games: 0,
      gamesChanged: 0,
    });
  });
});
