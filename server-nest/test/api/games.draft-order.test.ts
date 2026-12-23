// The order of the draft (GLOSSARY: «Номер выбора», S10.139): the rows of a team in `statistics`
// keep the order they were sent in, a new order replaces the old one.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  gameBody,
  lockGame,
  postGame,
  stat,
  TEAM_RED,
  TEAM_WHITE,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: the order of the draft', () => {
  let t: TestApp;
  let ids: string[];

  beforeAll(async () => {
    t = await createTestApp();
    ids = (await createPlayers(t, 5)).map(p => p.id);
  });
  afterAll(() => t.close());

  const statistics = (white: string[]) => [
    stat(ids[0], TEAM_WHITE.id, { isCaptain: true, goalsByFoot: 2 }),
    stat(ids[1], TEAM_RED.id, { isCaptain: true, goalsByFoot: 1 }),
    ...white.map(id => stat(id, TEAM_WHITE.id)),
  ];
  const whiteOrder = (body: {
    statistics: { playerId: string; teamId: string }[];
  }) =>
    body.statistics
      .filter(s => s.teamId === TEAM_WHITE.id)
      .map(s => s.playerId);

  it('keeps the order of the picks through a save and a new order', async () => {
    const created = await postGame(
      t,
      gameBody([ids[0], ids[1]], {
        number: 1,
        status: 'draft',
        statistics: statistics([ids[2], ids[3], ids[4]]),
      }),
    );
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const { id } = created.body.data;
    expect(whiteOrder(created.body.data)).toEqual([
      ids[0],
      ids[2],
      ids[3],
      ids[4],
    ]);

    await lockGame(t, id);
    const put = await t
      .api()
      .put(`/rest/games/${id}`)
      .set('Authorization', bearer(t))
      .send(
        gameBody([ids[0], ids[1]], {
          number: 1,
          status: 'draft',
          statistics: statistics([ids[4], ids[2], ids[3]]),
        }),
      );
    expect(put.status, JSON.stringify(put.body)).toBe(200);

    const read = await t
      .api()
      .get(`/rest/games/${id}`)
      .set('Authorization', bearer(t));
    expect(whiteOrder(read.body.data)).toEqual([
      ids[0],
      ids[4],
      ids[2],
      ids[3],
    ]);
  });
});
