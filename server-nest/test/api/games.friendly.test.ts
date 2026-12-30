// A friendly game is on the site and counts for nothing (S10.227, GLOSSARY: Дружеская игра).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  bearer,
  createPlayers,
  editor,
  gameBody,
  lockGame,
  moderator,
  postGame,
} from '../helpers/fixtures';
import { PreviewsService } from 'src/entities/previews/previews.service';
import { SEASON_CLOSING } from 'src/entities/seasons/season-closing.schema';
import { createTestApp, TestApp } from '../helpers/test-app';

const NEW_YEAR = 20261231;

describe('API: a friendly game', () => {
  let t: TestApp;
  let ids: [string, string];
  let fan: string;

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 3);
    ids = [players[0].id, players[1].id];
    fan = (players[2].user as unknown as { id: string }).id;
    // The league around it: the last games of S25/26 and one of an open season before
    for (const body of [
      gameBody(ids, { season: 2025, number: 1 }),
      gameBody(ids, { season: 2026, number: 1, fanIds: [fan] }),
      gameBody([ids[1], ids[0]], { season: 2026, number: 2 }),
    ]) {
      const res = await postGame(t, body);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      expect(res.body.data.status, JSON.stringify(res.body)).toBe('published');
    }
  });
  afterAll(() => t.close());

  /** Two captains without positions, no order of the goals, no half-time. */
  const friendly = (over: Record<string, unknown> = {}) => {
    const body = gameBody(ids, {
      kind: 'friendly',
      season: 2027,
      number: NEW_YEAR,
      playedAt: '2026-12-31T10:00:00.000Z',
      status: 'draft',
      ...over,
    });
    return {
      ...body,
      statistics:
        (over.statistics as object[]) ??
        body.statistics.map((s, i) => ({
          ...s,
          position: null,
          isMVP: i === 0,
        })),
    };
  };
  const send = (body: object, who = bearer(t)) =>
    t.api().post('/rest/games').set('Authorization', who).send(body);
  const vote = (id: string, who = bearer(t)) =>
    t.api().post(`/rest/games/${id}/confirm`).set('Authorization', who);
  const put = (id: string, body: object, who = bearer(t)) =>
    t.api().put(`/rest/games/${id}`).set('Authorization', who).send(body);
  const drop = (id: string) => t.model('Game').deleteOne({ _id: id }).exec();
  const publish = async (over: Record<string, unknown> = {}) => {
    const made = await send(friendly(over));
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const done = await vote(made.body.data.id);
    expect(done.status, JSON.stringify(done.body)).toBe(201);
    expect(done.body.data.status).toBe('published');
    return done.body.data as { id: string } & Record<string, any>;
  };

  /** Everything that tells of the league, for a guest and for the staff. */
  const league = async () => {
    const [a, b] = ids;
    const paths = [
      '/games?season=2027',
      '/games?season=2026',
      '/games?limit=100',
      '/games?season=2027&drafts=1',
      '/games/missing',
      '/games/queue',
      '/games/queue/weeks?show=waiting&limit=500',
      '/games/skipped?season=2027',
      `/games/duel?season=2027&number=${NEW_YEAR}`,
      '/games/duel?season=2026&number=2',
      '/stats/players',
      '/stats/players?from=2026-1&to=2027-53',
      '/stats/players?drafts=1',
      '/stats/seasons',
      `/stats/compare?a=${a}&b=${b}&season=all`,
      `/stats/compare?a=${a}&b=${b}&season=2027`,
      `/stats/players/${a}/profile?season=all`,
      `/stats/players/${a}/profile?season=2027`,
      `/stats/players/${a}/games?season=2027`,
      '/players',
      `/players/${a}`,
      '/players/tournament/2027',
      '/charts/top-players?system=total-points&season=2027',
      '/charts/top-players?system=ancient&season=2027',
      '/users/top-fans',
      '/users/top-fans?season=2027',
      '/users/fan-options',
      '/seasons/closing',
      '/seasons/2027/closing',
      '/seasons/2026/closing',
    ];
    const out: Record<string, { status: number; body: unknown }> = {};
    for (const path of paths) {
      for (const [who, token] of [
        ['guest', null],
        ['admin', bearer(t)],
      ] as const) {
        const req = t.api().get(`/rest${path}`);
        const res = await (token ? req.set('Authorization', token) : req);
        out[`${who} ${path}`] = {
          status: res.status,
          body: res.body?.data ?? res.text,
        };
      }
    }
    return out;
  };

  // The season ahead, the one in play and one before the games of the league
  it.each([
    [2027, '2026-12-31'],
    [2026, '2025-12-31'],
    [2025, '2024-12-31'],
  ])(
    'in %i changes no number of the league: a draft, published, changed, revoked',
    async (season, day) => {
      const before = await league();
      // The comparison is worth something: every address answers the staff
      expect(
        Object.entries(before)
          .filter(([key, r]) => key.startsWith('admin') && r.status !== 200)
          .map(([key, r]) => `${key} ${r.status}`),
      ).toEqual([]);

      const over = {
        season,
        number: Number(day.replaceAll('-', '')),
        playedAt: `${day}T10:00:00.000Z`,
        fanIds: [fan],
      };
      const made = await send(friendly(over));
      expect(made.status, JSON.stringify(made.body)).toBe(201);
      const { id } = made.body.data;
      expect(await league()).toEqual(before);

      expect((await vote(id)).body.data.status).toBe('published');
      expect(await league()).toEqual(before);

      await lockGame(t, id);
      const changed = await put(
        id,
        friendly({ ...over, status: 'published', description: 'Snow' }),
      );
      expect(changed.status, JSON.stringify(changed.body)).toBe(200);
      expect(await league()).toEqual(before);

      await t
        .api()
        .post(`/rest/games/${id}/revoke`)
        .set('Authorization', bearer(t))
        .send({ reason: 'A mistake' })
        .expect(201);
      expect(await league()).toEqual(before);
      await drop(id);
    },
  );

  it('no recalculation counts it, no migration gives it a forecast', async () => {
    const { id } = await publish({
      season: 2026,
      number: 20251231,
      playedAt: '2025-12-31T10:00:00.000Z',
    });
    const players = async () =>
      (await t.model('Player').find().sort({ _id: 1 }).lean()).map(
        (p: any) => p.metadata,
      );
    const before = await players();
    for (const [path, body] of [
      ['migrations/recalculate-games', { apply: true }],
      ['migrations/forecast-backfill', { apply: true }],
      ['players/recalculations/full', { seasonId: 2026, apply: true }],
      ['players/recalculations', { seasonId: 2026, playerIds: ids }],
    ] as const) {
      const res = await t
        .api()
        .post(`/rest/${path}`)
        .set('Authorization', bearer(t))
        .send(body);
      expect(res.status, `${path} ${JSON.stringify(res.body)}`).toBeLessThan(
        300,
      );
      expect(JSON.stringify(res.body)).not.toContain('MISSING_POSITION');
      expect(await players(), path).toEqual(before);
    }
    const stored: any = await t.model('Game').findById(id).lean();
    expect(stored.metadata.score).toEqual([2, 1]);
    expect(stored.metadata.forecast).toBeUndefined();
    await drop(id);
  });

  it('has no picture of a link and no line in the sitemap yet (S10.228)', async () => {
    const previews = t.app.get(PreviewsService, { strict: false });
    const open = vi.spyOn(previews as any, 'isOpen').mockResolvedValue(true);
    const { id } = await publish();
    const picture = (path: string) =>
      t.api().get(`/rest/previews/games/${path}`);
    expect((await picture(`2027/${NEW_YEAR}`)).status).toBe(404);
    // The pages are open and the league has its pictures
    expect((await picture('2026/1')).status).toBe(200);
    expect(await previews.sitemap()).not.toContain(String(NEW_YEAR));
    open.mockRestore();
    await drop(id);
  });

  it('is published by one person and seen by a guest, with its kind and its score', async () => {
    const { id } = await publish();
    const guest = await t.api().get(`/rest/games/${id}`);
    expect(guest.status).toBe(200);
    expect(guest.body.data).toMatchObject({
      kind: 'friendly',
      number: NEW_YEAR,
      season: 2027,
      metadata: { score: [2, 1] },
    });
    expect(guest.body.data.metadata.forecast).toBeUndefined();
    await drop(id);
  });

  it('another person than its creator may publish it', async () => {
    const made = await send(friendly(), editor(t));
    expect(made.status).toBe(201);
    const done = await vote(made.body.data.id, moderator(t));
    expect(done.body.data.status).toBe('published');
    await drop(made.body.data.id);
  });

  it('the list of games gives it only when asked', async () => {
    const { id } = await publish();
    const list = async (query: string) =>
      (await t.api().get(`/rest/games?season=2027${query}`)).body.data.map(
        (g: { id: string }) => g.id,
      );
    expect(await list('')).toEqual([]);
    expect(await list('&kind=league')).toEqual([]);
    expect(await list('&kind=friendly')).toEqual([id]);
    expect(await list('&kind=all')).toEqual([id]);
    expect((await t.api().get('/rest/games?kind=cup')).status).toBe(400);
    await drop(id);
  });

  it('stands between the Saturdays by its day', async () => {
    const made = [];
    for (const [number, playedAt] of [
      [20251231, '2025-12-31T10:00:00.000Z'],
      [20251210, '2025-12-10T10:00:00.000Z'],
    ] as const)
      made.push(await publish({ season: 2026, number, playedAt }));
    const list = async (order: string) =>
      (
        await t.api().get(`/rest/games?season=2026&kind=all&order=${order}`)
      ).body.data.map((g: { number: number }) => g.number);
    // 6 December, 10 December, 13 December, 31 December
    expect(await list('asc')).toEqual([1, 20251210, 2, 20251231]);
    expect(await list('desc')).toEqual([20251231, 2, 20251210, 1]);
    for (const { id } of made) await drop(id);
  });

  it('a published one is corrected without a revoke, and the history keeps it', async () => {
    const game = await publish();
    expect((await lockGame(t, game.id)).status).toBe(201);
    const body = friendly({ status: 'published' });
    (body.statistics[1] as Record<string, unknown>).goalsByFoot = 4;
    const res = await put(game.id, body);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data).toMatchObject({
      status: 'published',
      metadata: { score: [2, 4] },
    });
    expect(res.body.data.confirmations).toHaveLength(1);

    const history = await t
      .api()
      .get(`/rest/games/${game.id}/history`)
      .set('Authorization', bearer(t));
    expect(history.body.data.versions.length).toBeGreaterThan(1);

    // It stays a game that could be published, on the day of its address
    const spoilt = friendly({ status: 'published' });
    (spoilt.statistics[1] as Record<string, unknown>).isCaptain = false;
    expect((await put(game.id, spoilt)).status).toBe(400);
    expect((await put(game.id, { ...body, statistics: [] })).status).toBe(400);
    const moved = friendly({
      status: 'published',
      number: 20261230,
      playedAt: '2026-12-30T10:00:00.000Z',
    });
    expect((await put(game.id, moved)).status).toBe(400);
    await drop(game.id);
  });

  it('is not published without the captains', async () => {
    const made = await send(friendly({ statistics: [], status: 'new' }));
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect((await vote(made.body.data.id)).status).toBeGreaterThanOrEqual(400);
    await drop(made.body.data.id);
  });

  it('the kind is chosen once', async () => {
    const made = await send(friendly());
    const { id } = made.body.data;
    await lockGame(t, id);
    const league = gameBody(ids, {
      season: 2027,
      number: 4,
      status: 'draft',
    });
    const res = await put(id, league);
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('kind');
    expect(
      (
        await t
          .api()
          .patch(`/rest/games/${id}`)
          .set('Authorization', bearer(t))
          .send({ ...league, id })
      ).status,
    ).toBe(400);
    await drop(id);
  });

  it('refuses a wrong day, a number of a week and a skipped week', async () => {
    for (const over of [
      { number: 4 },
      { season: 2026 },
      { number: 20261230 },
      { status: 'skipped', statistics: [] },
      { status: 'published' },
    ])
      expect((await send(friendly(over))).status, JSON.stringify(over)).toBe(
        400,
      );
    // Such a number is only of a friendly game
    expect((await send(friendly({ kind: 'league' }))).status).toBe(400);
  });

  it('a day has one friendly game, a season has many, a Saturday has none (S10.231)', async () => {
    const first = await publish({
      season: 2026,
      number: 20251208,
      playedAt: '2025-12-08T15:00:00.000Z',
    });
    const second = await publish({
      season: 2026,
      number: 20251207,
      playedAt: '2025-12-07T15:00:00.000Z',
    });
    const again = await send(
      friendly({
        season: 2026,
        number: 20251207,
        playedAt: '2025-12-07T15:00:00.000Z',
      }),
    );
    expect(again.status).toBe(409);
    const saturday = await send(
      friendly({
        season: 2026,
        number: 20251206,
        playedAt: '2025-12-06T15:00:00.000Z',
      }),
    );
    expect(saturday.status).toBe(400);
    await drop(first.id);
    await drop(second.id);
  });

  it('an old one is entered into a closed season', async () => {
    await t
      .model(SEASON_CLOSING)
      .updateOne(
        { _id: 2025 },
        { $set: { closedAt: new Date() } },
        { upsert: true },
      )
      .exec();
    try {
      const game = await publish({
        season: 2025,
        number: 20241231,
        playedAt: '2024-12-31T10:00:00.000Z',
      });
      await drop(game.id);
      const league = await send(
        gameBody(ids, { season: 2025, number: 2, status: 'draft' }),
      );
      expect(league.status).toBe(409);
    } finally {
      await t.model(SEASON_CLOSING).deleteOne({ _id: 2025 }).exec();
    }
  });

  it('its own tag is its day', async () => {
    const { id } = await publish();
    const res = await t.api().get('/rest/tags/2026-12-31');
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.tag.label).toBe('2026-12-31');
    expect(res.body.data.games.map((g: { id: string }) => g.id)).toEqual([id]);
    await drop(id);
  });
});
