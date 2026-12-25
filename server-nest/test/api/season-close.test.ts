// The closing of a season: the list of tasks, the kept results, the lock of a closed season (S10.140)
import { weeksInSeason } from '@sfl/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SeasonsService } from '../../src/entities/seasons/seasons.service';
import {
  bearer,
  createPlayers,
  editor,
  gameBody,
  isSuccess,
  lockGame,
  moderator,
  postGame,
  revokeGame,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: the closing of a season', () => {
  let t: TestApp;
  let ids: [string, string];

  beforeAll(async () => {
    t = await createTestApp();
    const [a, b] = await createPlayers(t, 2);
    ids = [a.id, b.id];
  });
  afterAll(() => t.close());

  type Method = 'get' | 'post' | 'put' | 'delete';
  const call = (method: Method, path: string, body?: object) => {
    const req = t
      .api()
      [method](`/rest/seasons/${path}`)
      .set('Authorization', bearer(t));
    return body ? req.send(body) : req;
  };
  const closing = async (season: number) =>
    (await call('get', `${season}/closing`)).body.data;
  const run = (season: number, key: string) =>
    call('post', `${season}/closing/tasks/${key}`);
  const skip = (season: number, key: string, reason = 'Not this year') =>
    call('put', `${season}/closing/tasks/${key}/skip`, { reason });
  const stateOf = (
    data: { tasks: { key: string; state: string }[] },
    key: string,
  ) => data.tasks.find(x => x.key === key)?.state;

  /** Every week of the season but the given ones is a skipped week, written at once. */
  const skipWeeks = (season: number, but: number[]) =>
    t.model('Game').create(
      Array.from({ length: weeksInSeason(season) }, (_, i) => i + 1)
        .filter(n => !but.includes(n))
        .map(number => ({
          number,
          season,
          playedAt: new Date(),
          status: 'skipped',
          teams: [],
          statistics: [],
        })),
    );
  /** The tasks that are run by hand done, the games marked as not needed. */
  const closeSeason = async (season: number) => {
    await skip(season, 'games', 'Old season');
    for (const key of ['tournament', 'statistics', 'forecast'])
      expect((await run(season, key)).status).toBe(201);
    return await call('post', `${season}/closing`);
  };

  it('shows the list of a season that is over and says which games are not finished', async () => {
    await postGame(t, gameBody(ids, { season: 2018, number: 1 }));
    await postGame(
      t,
      gameBody(ids, { season: 2018, number: 2, status: 'draft' }),
    );
    await skipWeeks(2018, [1, 2, 3]);

    const data = await closing(2018);
    expect(data).toMatchObject({
      season: 2018,
      ended: 'calendar',
      closed: null,
      tournament: null,
      statistics: null,
      log: [],
    });
    expect(data.unfinished).toEqual([
      { number: 2, problem: 'not-published' },
      { number: 3, problem: 'missing' },
    ]);
    expect(data.tasks.map((x: { state: string }) => x.state)).toEqual([
      'open',
      'open',
      'open',
      'done',
      'open',
    ]);
  });

  it('a season that goes on has the list, but nothing is run and it is not closed', async () => {
    const season = 2099;
    expect((await closing(season)).ended).toBeNull();
    expect((await run(season, 'tournament')).status).toBe(409);
    expect((await skip(season, 'games')).status).toBe(409);
    expect((await call('post', `${season}/closing`)).status).toBe(409);
  });

  it('keeps the results of the tournament and of the statistics, with who and when', async () => {
    await postGame(t, gameBody(ids, { season: 2019, number: 1 }));

    const recorded = await run(2019, 'tournament');
    expect(recorded.status).toBe(201);
    expect(recorded.body.data.tournament).toMatchObject({
      entrants: [],
      champion: null,
      standings: [
        { id: ids[0], games: 1, w: 1 },
        { id: ids[1], games: 1, l: 1 },
      ],
    });
    expect(
      recorded.body.data.tasks.find(
        (x: { key: string }) => x.key === 'tournament',
      ),
    ).toMatchObject({ state: 'done', by: 'Admin', at: expect.any(String) });

    const fixed = (await run(2019, 'statistics')).body.data.statistics;
    expect(fixed.leaders).toEqual({ ancient: [ids[0]], positional: [] });
    expect(fixed.players[0]).toEqual({
      playerId: ids[0],
      games: 1,
      goals: 2,
      ancient: 2,
      positional: null,
      mvp: 0,
    });
  });

  it('the statistics are calculated anew: a wrong stored number is repaired before it is kept', async () => {
    const [a, b] = await createPlayers(t, 2);
    await postGame(t, gameBody([a.id, b.id], { season: 2012, number: 1 }));
    await t.model('Player').updateOne(
      { _id: a.id },
      {
        $set: {
          'metadata.bySeason.2012.ancientRatingSystem.totalPoints': 99,
        },
      },
    );
    const { statistics } = (await run(2012, 'statistics')).body.data;
    expect(statistics.players[0]).toMatchObject({ playerId: a.id, ancient: 2 });
  });

  it('a game changed after a result makes the task open again', async () => {
    const created = await postGame(
      t,
      gameBody(ids, { season: 2020, number: 1 }),
    );
    await run(2020, 'tournament');
    expect(stateOf(await closing(2020), 'tournament')).toBe('done');

    await revokeGame(t, created.body.data.id);
    const after = await closing(2020);
    expect(
      after.tasks.find((x: { key: string }) => x.key === 'tournament'),
    ).toMatchObject({ state: 'open', stale: true });
  });

  it('an entrant marked after the tournament was recorded makes it open again', async () => {
    await run(2013, 'tournament');
    await t
      .api()
      .put(`/rest/players/${ids[0]}/tournament/2013`)
      .set('Authorization', bearer(t));
    expect(stateOf(await closing(2013), 'tournament')).toBe('open');
    expect(
      stateOf((await run(2013, 'tournament')).body.data, 'tournament'),
    ).toBe('done');
  });

  it('a task is marked as not needed with a reason, and the mark is taken back', async () => {
    expect((await skip(2021, 'forecast', ' ')).status).toBe(400);
    const skipped = (await skip(2021, 'forecast', 'Too few games')).body.data;
    expect(
      skipped.tasks.find((x: { key: string }) => x.key === 'forecast'),
    ).toMatchObject({ state: 'skipped', reason: 'Too few games', by: 'Admin' });

    const back = await call('delete', '2021/closing/tasks/forecast/skip');
    expect(stateOf(back.body.data, 'forecast')).toBe('open');
  });

  it('taking the mark back keeps a task that was run', async () => {
    await run(2021, 'forecast');
    const back = await call('delete', '2021/closing/tasks/forecast/skip');
    expect(stateOf(back.body.data, 'forecast')).toBe('done');
  });

  it('an unknown task is 404, an invalid season 400, the games are not run', async () => {
    expect((await run(2021, 'party')).status).toBe(404);
    expect((await call('get', '21/closing')).status).toBe(400);
    expect((await run(2021, 'games')).status).toBe(400);
  });

  it('is closed only when no task is open', async () => {
    const early = await call('post', '2022/closing');
    expect(early.status).toBe(409);
    expect(early.body.error.message).toContain('Finish every game');

    const closed = await closeSeason(2022);
    expect(closed.status).toBe(201);
    expect(closed.body.data).toMatchObject({
      closed: { by: 'Admin', at: expect.any(String) },
      log: [{ action: 'closed', by: 'Admin', reason: null }],
    });
    expect((await call('post', '2022/closing')).status).toBe(409);
    expect((await run(2022, 'statistics')).status).toBe(409);
    expect((await skip(2022, 'forecast')).status).toBe(409);
  });

  describe('a closed season', () => {
    const season = 2023;
    let published: string;
    let draft: string;

    beforeAll(async () => {
      published = (await postGame(t, gameBody(ids, { season, number: 1 }))).body
        .data.id;
      draft = (
        await postGame(t, gameBody(ids, { season, number: 2, status: 'draft' }))
      ).body.data.id;
      await lockGame(t, draft);
      expect((await closeSeason(season)).status).toBe(201);
    });

    const game = (method: 'post' | 'put' | 'patch' | 'delete', path: string) =>
      t.api()[method](`/rest/games${path}`).set('Authorization', bearer(t));

    it('its entrants of the tournament do not change: 409', async () => {
      const path = `/rest/players/${ids[0]}/tournament/${season}`;
      const auth = { Authorization: bearer(t) };
      expect((await t.api().put(path).set(auth)).status).toBe(409);
      expect((await t.api().delete(path).set(auth)).status).toBe(409);
    });

    it('its games are not made, changed, confirmed or revoked: 409 that says why', async () => {
      const body = gameBody(ids, { season, number: 2, status: 'draft' });
      const refused = await Promise.all([
        game('post', '').send(
          gameBody(ids, { season, number: 3, status: 'draft' }),
        ),
        game('patch', `/${draft}`).send({ ...body, id: draft }),
        game('put', `/${draft}`).send(body),
        game('post', `/${draft}/lock`),
        game('post', `/${draft}/confirm`),
        game('delete', `/${draft}/confirm`),
        game('post', `/${published}/revoke`).send({ reason: 'A mistake' }),
      ]);
      expect(refused.map(r => r.status)).toEqual(Array(7).fill(409));
      for (const r of refused)
        expect(r.body.error.message).toContain('S22/23 is closed');
      const stored = await t.model('Game').findById(published).lean();
      expect(stored.status).toBe('published');
    });

    it('a game of another season does not move into it', async () => {
      const other = (
        await postGame(
          t,
          gameBody(ids, { season: 2024, number: 9, status: 'draft' }),
        )
      ).body.data.id;
      await lockGame(t, other);
      const res = await game('put', `/${other}`).send(
        gameBody(ids, { season, number: 9, status: 'draft' }),
      );
      expect(res.status).toBe(409);
      expect(res.body.error.message).toContain('S22/23 is closed');
    });

    it('opens again with a reason, which stays in the journal; the results stay too', async () => {
      const bare = await call('post', `${season}/closing/reopen`, {});
      expect(bare.status).toBe(400);
      const res = await call('post', `${season}/closing/reopen`, {
        reason: 'A wrong score',
      });
      expect(res.status).toBe(201);
      expect(res.body.data.closed).toBeNull();
      expect(res.body.data.statistics).not.toBeNull();
      expect(
        res.body.data.log.map((x: { action: string; reason: string }) => [
          x.action,
          x.reason,
        ]),
      ).toEqual([
        ['closed', null],
        ['reopened', 'A wrong score'],
      ]);
      expect(isSuccess((await revokeGame(t, published)).status)).toBe(true);
      expect(
        (await call('post', `${season}/closing/reopen`, { reason: 'x' }))
          .status,
      ).toBe(409);
    });
  });

  it('the journal of the actions has the closing (GET /audit)', async () => {
    const { data } = (
      await t.api().get('/rest/audit').set('Authorization', bearer(t))
    ).body;
    expect(data.map((x: { route: string }) => x.route)).toContain(
      '/rest/seasons/:season/closing/reopen',
    );
  });

  describe('the overview for the staff', () => {
    const day = (iso: string) => new Date(`${iso}T18:00:00.000Z`);
    const service = () => t.app.get(SeasonsService, { strict: false });

    it('is open to those who confirm games, the list only to who closes seasons', async () => {
      const as = (token: string, path: string) =>
        t.api().get(`/rest/seasons/${path}`).set('Authorization', token);
      expect((await as(moderator(t), 'closing')).status).toBe(200);
      expect((await as(moderator(t), '2024/closing')).status).toBe(403);
      expect((await as(editor(t), '2024/closing')).status).toBe(403);
    });

    it('the season that is over waits until it is closed', async () => {
      expect(await service().overview(day('2025-06-01'))).toEqual({
        working: 2025,
        pending: 2024,
      });
      await closeSeason(2024);
      expect(await service().overview(day('2025-06-01'))).toEqual({
        working: 2025,
        pending: null,
      });
    });

    it('the last game of the season makes it wait on the same day', async () => {
      const last = day('2025-11-29');
      expect((await service().overview(last)).pending).toBeNull();
      await postGame(
        t,
        gameBody(ids, { season: 2025, number: 52, status: 'draft' }),
      );
      expect((await service().overview(last)).pending).toBe(2025);
    });

    it('the next season is started before its first Saturday, for everybody', async () => {
      const between = day('2025-12-02');
      expect((await service().overview(between)).working).toBe(2025);
      await run(2025, 'next-season');
      expect((await service().overview(between)).working).toBe(2026);
    });
  });
});
