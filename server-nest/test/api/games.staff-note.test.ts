// The note of the staff on a game (S10.103): kept with the game, never published.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers, gameBody, postGame } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: the note of the staff on a game', () => {
  let t: TestApp;
  let ids: [string, string];

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
  });
  afterAll(() => t.close());

  it('is saved with the game and read back by the staff', async () => {
    const created = await postGame(
      t,
      gameBody(ids, {
        number: 1,
        status: 'published',
        staffNote: 'Ask Nik who passed for the 2nd goal',
      }),
    );
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const { id } = created.body.data;

    const staff = await t
      .api()
      .get(`/rest/games/${id}`)
      .set('Authorization', bearer(t));
    expect(staff.body.data.staffNote).toBe(
      'Ask Nik who passed for the 2nd goal',
    );

    const guest = await t.api().get(`/rest/games/${id}`);
    expect(guest.status).toBe(200);
    expect(guest.body.data).not.toHaveProperty('staffNote');

    const list = await t.api().get('/rest/games').query({ season: 2024 });
    for (const game of list.body.data)
      expect(game).not.toHaveProperty('staffNote');
  });

  it('a note longer than a pasted page is refused', async () => {
    const res = await t
      .api()
      .post('/rest/games')
      .set('Authorization', bearer(t))
      .send(
        gameBody(ids, {
          number: 2,
          status: 'draft',
          staffNote: 'x'.repeat(20001),
        }),
      );
    expect(res.status).toBe(400);
  });
});
