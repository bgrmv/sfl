// The public list of games scrolls newest first in portions of 10 (S10.102): `status=published`
// keeps the drafts out for the staff too, `order=desc` turns a season, `limit` and `offset`
// cut the portion.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers, gameBody, postGame } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: GET /games in portions, newest first (S10.102)', () => {
  let t: TestApp;
  const season = 2024;

  beforeAll(async () => {
    t = await createTestApp();
    const ids = (await createPlayers(t, 2)).map(p => p.id) as [string, string];
    for (let number = 1; number <= 12; number++) {
      const res = await postGame(
        t,
        gameBody(ids, {
          number,
          playedAt: new Date(
            Date.UTC(2023, 9, 7 + (number - 1) * 7),
          ).toISOString(),
        }),
      );
      expect(res.status, JSON.stringify(res.body)).toBe(201);
    }
    // A draft of the staff: not in the public list, even when the staff reads it
    const draft = await postGame(
      t,
      gameBody(ids, {
        number: 13,
        status: 'draft',
        playedAt: '2024-01-06T10:00:00.000Z',
      }),
    );
    expect(draft.status).toBe(201);
  });
  afterAll(() => t.close());

  const page = (query: string, auth = true) => {
    const req = t.api().get(`/rest/games?season=${season}&${query}`);
    return auth ? req.set('Authorization', bearer(t)) : req;
  };
  const numbers = (res: { body: { data: { number: number }[] } }) =>
    res.body.data.map(g => g.number);

  it('the first portion is the 10 newest published games, for the staff too', async () => {
    const res = await page('status=published&order=desc&limit=10&offset=0');
    expect(res.status).toBe(200);
    expect(numbers(res)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
  });

  it('the next portion goes on from the offset and ends the list', async () => {
    const res = await page('status=published&order=desc&limit=10&offset=10');
    expect(numbers(res)).toEqual([2, 1]);
  });

  it('a guest gets the same portions', async () => {
    const res = await page('order=desc&limit=10', false);
    expect(numbers(res)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
  });

  it('without status the staff still sees its drafts, the season oldest first', async () => {
    const res = await page('');
    expect(numbers(res)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });

  it('refuses a status other than published and an unknown order', async () => {
    expect((await page('status=draft')).status).toBe(400);
    expect((await page('order=up')).status).toBe(400);
  });
});
