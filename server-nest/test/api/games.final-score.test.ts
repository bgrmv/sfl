// The final score written down for the check of the table (GLOSSARY: «Сверка счёта», S10.85).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers, gameBody, postGame } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: the final score against the statistics', () => {
  let t: TestApp;
  let ids: [string, string];

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
  });
  afterAll(() => t.close());

  const draft = async (number: number, finalScore?: unknown) => {
    const res = await t
      .api()
      .post('/rest/games')
      .set('Authorization', bearer(t))
      .send(gameBody(ids, { number, status: 'draft', finalScore }));
    return res;
  };
  const confirm = (id: string) =>
    t.api().post(`/rest/games/${id}/confirm`).set('Authorization', bearer(t));

  it('a game with another score than its table is not confirmed', async () => {
    // The table of `gameBody` says 2 : 1
    const created = await draft(1, [2, 3]);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body.data.finalScore).toEqual([2, 3]);

    const res = await confirm(created.body.data.id);
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('statistics 1, final score 3');
  });

  it('the same score, half of it or none is confirmed', async () => {
    let number = 2;
    for (const finalScore of [[2, 1], [null, 1], [null, null], undefined]) {
      const created = await draft(number++, finalScore);
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      const res = await confirm(created.body.data.id);
      expect(isOk(res.status), JSON.stringify(res.body)).toBe(true);
    }
  });

  it('visitors do not get it', async () => {
    const created = await postGame(
      t,
      gameBody(ids, { number: 6, finalScore: [2, 1] }),
    );
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const guest = await t.api().get(`/rest/games/${created.body.data.id}`);
    expect(guest.status).toBe(200);
    expect(guest.body.data).not.toHaveProperty('finalScore');
  });

  it('only whole numbers from 0 are a score', async () => {
    for (const finalScore of [[-1, 0], [1.5, 0], [1], [1000, 0]])
      expect((await draft(7, finalScore)).status).toBe(400);
  });
});

const isOk = (status: number) => status >= 200 && status < 300;
