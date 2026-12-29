// The order of the goals and the assist before a goal by head (S10.27).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  confirmTwice,
  createPlayers,
  gameBody,
  gameDay,
  lockGame,
  stat,
  TEAM_RED,
  TEAM_WHITE,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: the order of the goals', () => {
  let t: TestApp;
  let p: string[];
  let counter = 0;

  beforeAll(async () => {
    t = await createTestApp();
    p = (await createPlayers(t, 4)).map(player => player.id);
  });
  afterAll(() => t.close());

  const admin = () => ({ Authorization: bearer(t) });

  /** White: a scores with the head (assist of b) and with the leg (assist of c); red: x scores a penalty. */
  const body = (over: Record<string, unknown> = {}, withEvents = true) => ({
    ...gameBody([p[0], p[3]], { number: ++counter, status: 'draft' }),
    statistics: [
      stat(p[0], TEAM_WHITE.id, {
        isCaptain: true,
        goalsByHead: 1,
        goalsByFoot: 1,
        position: 'FWD',
      }),
      stat(p[1], TEAM_WHITE.id, { assists: 1, position: 'MID' }),
      stat(p[2], TEAM_WHITE.id, { assists: 1, position: 'DEF' }),
      stat(p[3], TEAM_RED.id, {
        isCaptain: true,
        goalsByPenalty: 1,
        position: 'GK',
      }),
    ],
    ...(withEvents
      ? {
          events: [
            {
              n: 1,
              kind: 'head',
              teamId: TEAM_WHITE.id,
              authorId: p[0],
              assistIds: [p[1]],
            },
            {
              n: 2,
              kind: 'penalty',
              teamId: TEAM_RED.id,
              authorId: p[3],
              assistIds: [],
            },
            {
              n: 3,
              kind: 'goal',
              teamId: TEAM_WHITE.id,
              authorId: p[0],
              assistIds: [p[2]],
            },
          ],
          halfTimeAfter: 1,
        }
      : { events: undefined, halfTimeAfter: null }),
    ...over,
  });
  const create = async (b: ReturnType<typeof body>) => {
    const res = await t.api().post('/rest/games').set(admin()).send(b);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data.id as string;
  };
  const published = async (b: ReturnType<typeof body>) => {
    const id = await create(b);
    return (await confirmTwice(t, id)).body.data;
  };

  it('a game with the order of the goals is saved and read back with it', async () => {
    const id = await create(body());

    const game = (await t.api().get(`/rest/games/${id}`).set(admin())).body
      .data;
    expect(game.events.map((e: { kind: string }) => e.kind)).toEqual([
      'head',
      'penalty',
      'goal',
    ]);
  });

  it('an assist before a goal by head is worth 2: the points of the assister and of the game', async () => {
    const withEvents = await published(body());
    // Only a draft has no order (S10.225): its metadata are counted all the same
    const without = (
      await t.api().post('/rest/games').set(admin()).send(body({}, false))
    ).body.data;

    const points = (game: any, id: string) =>
      game.metadata.players[id].totalPoints;
    expect(points(withEvents, p[1])).toBe(2); // assist before the head goal
    expect(points(withEvents, p[2])).toBe(1); // assist before the foot goal
    expect(points(without, p[1])).toBe(1);
    expect(withEvents.metadata.totalPoints).toBe(
      without.metadata.totalPoints + 1,
    );
    // Everything else is the same: the score, the winner, the MVP
    expect(withEvents.metadata.score).toEqual(without.metadata.score);
    expect(withEvents.metadata.mvpListIds).toEqual(without.metadata.mvpListIds);
  });

  it('the season of the assister counts the extra point and equals a full calculation', async () => {
    const res = await t.api().get(`/rest/players/${p[1]}`).set(admin());
    const season = res.body.data.metadata.bySeason['2024'];

    expect(season.ancientRatingSystem.totalPoints).toBe(2);
    const report = await t
      .api()
      .post('/rest/players/recalculations/full')
      .set(admin())
      .send({ seasonId: 2024, apply: false });
    expect(report.body.data.differences).toEqual([]);
  });

  /** Red puts one into its own net after a header of b, c passed; red scores a penalty (S10.222). */
  const attacked = (attack: Record<string, unknown>, assists = 1) => ({
    ...body(),
    halfTimeAfter: 0,
    statistics: [
      stat(p[0], TEAM_WHITE.id, { isCaptain: true, position: 'GK' }),
      stat(p[1], TEAM_WHITE.id, { assists, position: 'MID' }),
      stat(p[2], TEAM_WHITE.id, { assists, position: 'DEF' }),
      stat(p[3], TEAM_RED.id, {
        isCaptain: true,
        goalsByOwn: 1,
        position: 'GK',
      }),
    ],
    events: [
      {
        n: 1,
        kind: 'own',
        teamId: TEAM_WHITE.id,
        authorId: p[3],
        assistIds: [p[2]],
        ...attack,
      },
    ],
  });

  it('an own goal after a header weighs 2 and its attack is kept, in the history too', async () => {
    const attack = { attack: 'head', attackerId: p[1] };
    const game = await published(attacked(attack) as never);

    expect(game.events[0]).toMatchObject(attack);
    expect(game.metadata.score).toEqual([2, 0]);
    expect(game.metadata.players[p[1]].totalPoints).toBe(2);
    expect(game.metadata.players[p[2]].totalPoints).toBe(2);
    expect(game.metadata.players[p[3]].totalPoints).toBe(-2);

    const read = await t.api().get(`/rest/games/${game.id}`);
    expect(read.body.data.events[0]).toMatchObject(attack);
  });

  it('a change of the attack alone counts again and is kept in the history', async () => {
    const draft = attacked({ attack: 'foot', attackerId: p[1] });
    const id = await create(draft as never);
    // The vote closes the version: the change goes into the next one
    await t.api().post(`/rest/games/${id}/confirm`).set(admin());
    await lockGame(t, id);
    const changed = await t
      .api()
      .put(`/rest/games/${id}`)
      .set(admin())
      .send({
        ...draft,
        events: [{ ...draft.events[0], attack: 'head' }],
      });
    expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    expect(changed.body.data.metadata.score).toEqual([2, 0]);
    const history = await t.api().get(`/rest/games/${id}/history`).set(admin());
    expect(history.body.data.since).toMatchObject([
      {
        field: 'goal',
        before: { attack: 'foot', attackerId: p[1] },
        after: { attack: 'head', attackerId: p[1] },
      },
    ]);
  });

  it('an own goal without the attack is saved as before: 1 in the score, no assists', async () => {
    const game = await published(attacked({}, 0) as never);

    expect(game.metadata.score).toEqual([1, 0]);
    expect(game.metadata.players[p[2]].totalPoints).toBe(0);
    expect(game.metadata.players[p[3]].totalPoints).toBe(-1);
  });

  it('the last touch of a player of the wrong team is refused with the place', async () => {
    const res = await t
      .api()
      .post('/rest/games')
      .set(admin())
      .send(attacked({ attack: 'head', attackerId: p[3] }));

    expect(res.status).toBe(400);
    expect(
      res.body.error.issues.map((i: { path: string }) => i.path),
    ).toContain('events.0.attackerId');
  });

  it('events that do not match the totals are refused with the place', async () => {
    const bad = body();
    (bad.events as { assistIds: string[] }[])[0].assistIds = [p[0]];

    const res = await t.api().post('/rest/games').set(admin()).send(bad);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(
      res.body.error.issues.map((i: { path: string }) => i.path),
    ).toContain('events.0.assistIds.0');
  });

  it('a revoke and a new save with other events change the points back and forth', async () => {
    const game = await published(body());
    const id = game.id;
    expect(game.metadata.players[p[1]].totalPoints).toBe(2);

    await t
      .api()
      .post(`/rest/games/${id}/revoke`)
      .set(admin())
      .send({ reason: 'The order was wrong' });
    await lockGame(t, id);
    const edited = body({
      number: game.number,
      playedAt: gameDay(game.season, game.number),
    });
    // The two assists change places: b passed before the goal by foot
    const events = edited.events as { assistIds: string[] }[];
    [events[0].assistIds, events[2].assistIds] = [
      events[2].assistIds,
      events[0].assistIds,
    ];
    const put = await t
      .api()
      .put(`/rest/games/${id}`)
      .set(admin())
      .send(edited);
    expect(put.status).toBe(200);
    expect(
      (await confirmTwice(t, id)).body.data.metadata.players[p[1]].totalPoints,
    ).toBe(1);
  });
});
