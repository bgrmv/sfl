import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PublishedGamesCache } from '../../src/entities/statistics';
import { seedDev } from '../../src/seed/dev-seed';
import { createTestApp, type TestApp } from '../helpers/test-app';

// `GET /stats/players`: a period of the statistics from round to round (S10.30)

describe('GET /stats/players', { timeout: 180_000 }, () => {
  let t: TestApp;
  let mediaDir: string;
  let stored: Map<string, any>;

  beforeAll(async () => {
    t = await createTestApp();
    mediaDir = mkdtempSync(join(tmpdir(), 'sfl-stats-media-'));
    await seedDev(t.app, { mediaDir });
    // The seed replaces the accounts, so the tokens of the test app are void
    for (const [field, name] of [
      ['userToken', 'USER'],
      ['moderatorToken', 'MODERATOR'],
    ] as const) {
      const role = await t.model('Role').findOne({ name }).lean();
      const email = `stats-${name.toLowerCase()}@sfl.test`;
      await t.model('User').create({ email, name, roles: [role._id] });
      t[field] = (await t.signIn(email)).accessToken;
    }
    const players = await t.model('Player').find().lean().exec();
    stored = new Map(players.map((p: any) => [String(p._id), p.metadata]));
  });
  afterAll(async () => {
    await t.close();
    rmSync(mediaDir, { recursive: true, force: true });
  });

  const range = (query: Record<string, string> = {}) =>
    t.api().get('/rest/stats/players').query(query);

  it('is open to everyone and gives the public player, never the email', async () => {
    const res = await range({ from: '2027-1', to: '2027-53' });
    expect(res.status).toBe(200);
    expect(res.body.data.players.length).toBeGreaterThan(0);
    for (const p of res.body.data.players) {
      expect(p.user).not.toHaveProperty('email');
      expect(p.metadata).toHaveProperty('byRange');
    }
  });

  it('a period of one whole season equals the stored season of every player', async () => {
    const res = await range({ from: '2026-1', to: '2026-53' });
    expect(res.body.data.games).toBeGreaterThan(0);
    for (const p of res.body.data.players) {
      expect(p.metadata.byRange, p.nickname).toEqual(
        stored.get(p.id).bySeason['2026'],
      );
    }
  });

  it('a period of all the games equals the stored career', async () => {
    const res = await range();
    for (const p of res.body.data.players) {
      expect(p.metadata.byRange, p.nickname).toEqual(stored.get(p.id).byCareer);
    }
  });

  it('counts the positional system by the games of S26/27 only (S10.133)', async () => {
    const before = await range({ from: '2026-1', to: '2026-53' });
    expect(before.body.data.positionalGames).toBe(0);
    for (const p of before.body.data.players)
      expect(p.metadata.byRange).not.toHaveProperty('positionalRatingSystem');

    const mixed = await range({ from: '2026-40', to: '2027-53' });
    expect(mixed.body.data.positionalGames).toBeGreaterThan(0);
    expect(mixed.body.data.positionalGames).toBeLessThan(mixed.body.data.games);
  });

  it('tells who is active and the main role in the period, roles only from S26/27', async () => {
    const before = await range({ from: '2026-1', to: '2026-53' });
    for (const p of before.body.data.players) {
      expect(typeof p.active).toBe('boolean');
      expect(p.mainRole).toBeNull();
    }
    const after = await range({ from: '2027-1', to: '2027-53' });
    expect(
      after.body.data.players.some((p: any) =>
        ['GK', 'DEF', 'MID', 'FWD'].includes(p.mainRole),
      ),
    ).toBe(true);
    // The side of the main role, for the filter of the wizard (S10.113)
    for (const p of before.body.data.players) expect(p.mainSide).toBeNull();
    expect(
      after.body.data.players.some(
        (p: any) => p.mainRole !== 'GK' && typeof p.mainSide === 'string',
      ),
    ).toBe(true);
    for (const p of after.body.data.players)
      if (!p.mainRole) expect(p.mainSide).toBeNull();
  });

  it('names the rounds it covers, and an empty period has no players', async () => {
    const res = await range({ from: '2027-2', to: '2027-3' });
    expect(res.body.data.from).toBe('2027-2');
    expect(res.body.data.to).toBe('2027-3');

    const empty = await range({ from: '2030-1', to: '2030-2' });
    expect(empty.status).toBe(200);
    expect(empty.body.data).toMatchObject({
      games: 0,
      positionalGames: 0,
      players: [],
    });
  });

  it('lists every published game of the league for the pickers, oldest first', async () => {
    const res = await range({ from: '2027-1', to: '2027-3' });
    const rounds = res.body.data.rounds;
    const published = await t
      .model('Game')
      .countDocuments({ status: 'published', deletedAt: null });
    expect(rounds).toHaveLength(published);
    expect(rounds[0]).toEqual({
      season: expect.any(Number),
      number: expect.any(Number),
      date: expect.any(String),
    });
    const keys = rounds.map((r: any) => r.season * 100 + r.number);
    expect(keys).toEqual([...keys].sort((a, b) => a - b));
  });

  it('the period without its last game gives the previous table, for the trend of the place', async () => {
    const res = await range({ from: '2026-1', to: '2026-53' });
    const prev = await range({ from: '2026-1', to: res.body.data.to });
    expect(res.body.data.previous).toMatch(/^2026-\d+$/);
    const before = await range({ from: '2026-1', to: res.body.data.previous });
    const byId = new Map(
      before.body.data.players.map((p: any) => [p.id, p.metadata.byRange]),
    );
    for (const p of prev.body.data.players)
      expect(p.metadata.byPrevious ?? null, p.nickname).toEqual(
        byId.get(p.id) ?? null,
      );
  });

  describe('drafts for the staff: a preview, never the ranking', () => {
    const season = { from: '2027-1', to: '2027-53' };
    const asked = (token?: string, drafts = true) => {
      const req = range({ ...season, ...(drafts ? { drafts: '1' } : {}) });
      return token ? req.set('Authorization', `Bearer ${token}`) : req;
    };
    const draftRounds = (body: any) =>
      body.data.rounds.filter((r: any) => r.draft).length;

    it('a guest and a plain user get the published games only, drafts or not', async () => {
      const plain = (await asked(undefined, false)).body.data;
      for (const token of [undefined, t.userToken]) {
        const res = await asked(token);
        expect(res.status).toBe(200);
        expect(res.body.data.drafts).toBe(0);
        expect(res.body.data.games).toBe(plain.games);
        expect(draftRounds(res.body)).toBe(0);
      }
    });

    it('a moderator who asks gets the drafts too, counted and marked in the pickers', async () => {
      const plain = (await asked(t.moderatorToken, false)).body.data;
      expect(plain.drafts).toBe(0);
      const res = await asked(t.moderatorToken);
      expect(res.status).toBe(200);
      const data = res.body.data;
      expect(data.drafts).toBeGreaterThan(0);
      expect(data.games).toBe(plain.games + data.drafts);
      expect(draftRounds(res.body)).toBe(data.drafts);
    });

    it('every game a draft, as on prod: the staff preview still has its active players', async () => {
      const games = t.model('Game');
      const published = await games
        .find({ status: 'published' }, { _id: 1 })
        .lean()
        .exec();
      const ids = published.map((g: any) => g._id);
      // Past the API, so what the server keeps is dropped by hand (S13.8)
      const kept = t.app.get(PublishedGamesCache, { strict: false });
      await games.updateMany({ _id: { $in: ids } }, { status: 'draft' });
      kept.clear();
      try {
        const guest = (await asked()).body.data;
        expect(guest.players).toHaveLength(0);
        const staff = (await asked(t.moderatorToken)).body.data;
        expect(staff.drafts).toBe(staff.games);
        expect(staff.players.length).toBeGreaterThan(0);
        expect(staff.players.some((p: any) => p.active)).toBe(true);
      } finally {
        await games.updateMany({ _id: { $in: ids } }, { status: 'published' });
        kept.clear();
      }
    });

    it('the drafts change nothing stored: the seasons of the players stay', async () => {
      await asked(t.token);
      const players = await t.model('Player').find().lean().exec();
      for (const p of players as any[])
        expect(p.metadata).toEqual(stored.get(String(p._id)));
    });
  });

  describe('GET /stats/players/:id/games: the points of each game (S10.163)', () => {
    const gamesOf = (id: string, season?: string) =>
      t
        .api()
        .get(`/rest/stats/players/${id}/games`)
        .query(season ? { season } : {});
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

    it.each(['2026', '2027'])(
      'the games of S%s add up to the stored season in every system',
      async season => {
        let checked = 0;
        for (const [id, metadata] of stored) {
          const own = metadata?.bySeason?.[season];
          if (!own) continue;
          const res = await gamesOf(id, season);
          expect(res.status).toBe(200);
          const { games } = res.body.data;
          expect(games.map((g: any) => g.id)).toEqual(own.gamesIds);
          for (const system of ['ancient', 'positional'] as const) {
            const rating = own[`${system}RatingSystem`];
            const counted = games.flatMap((g: any) => g[system] ?? []);
            expect(sum(counted.map((g: any) => g.totalPoints))).toBeCloseTo(
              rating?.totalPoints ?? 0,
            );
            expect(counted.map((g: any) => g.outcome)).toEqual(
              rating?.gamesOutcomes ?? [],
            );
          }
          checked += games.length;
        }
        expect(checked).toBeGreaterThan(0);
      },
    );

    it('names the last published game of the season, whoever played it', async () => {
      const last = await t
        .model('Game')
        .findOne({ season: 2027, status: 'published', deletedAt: null })
        .sort({ number: -1 })
        .lean();
      for (const id of [...stored.keys(), '0'.repeat(24)]) {
        const { data } = (await gamesOf(id, '2027')).body;
        expect(data.season).toBe(2027);
        expect(data.lastNumber).toBe(last.number);
      }
    });

    it('a stranger or an empty season has no games', async () => {
      const [id] = stored.keys();
      expect((await gamesOf('0'.repeat(24), '2027')).body.data.games).toEqual(
        [],
      );
      expect((await gamesOf(id, '2030')).body.data).toEqual({
        season: 2030,
        lastNumber: 0,
        games: [],
      });
    });

    it('refuses an id that is not one and a season that is not a year', async () => {
      const [id] = stored.keys();
      expect((await gamesOf('nobody', '2027')).status).toBe(400);
      expect((await gamesOf(id)).status).toBe(400);
      expect((await gamesOf(id, '26-27')).status).toBe(400);
    });
  });

  describe('GET /stats/players/:id/profile: how a player plays (S10.58)', () => {
    const profileOf = (id: string, season?: string) =>
      t
        .api()
        .get(`/rest/stats/players/${id}/profile`)
        .query(season ? { season } : {});
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
    const pairs = (p: any) => [...p.opponents, ...p.allies];

    it.each(['2026', '2027', 'all'])(
      'season %s: the games and wins by colour are those of the stored statistics',
      async season => {
        let games = 0;
        for (const [id, metadata] of stored) {
          const own =
            season === 'all'
              ? metadata?.byCareer
              : metadata?.bySeason?.[season];
          if (!own?.totalGames) continue;
          const res = await profileOf(id, season);
          expect(res.status).toBe(200);
          const { yellow, red } = res.body.data.ancient.colors;
          // Only a transfer plays for both colours in one game, he is in neither
          const single =
            own.totalPlayedAsFirstDraft + own.totalPlayedAsSecondDraft;
          const transfers = single - own.totalGames;
          expect(yellow.games + red.games).toBe(own.totalGames - transfers);
          if (!transfers)
            expect(yellow.won + red.won).toBe(
              own.ancientRatingSystem.totalWonGames,
            );
          games += yellow.games + red.games;
        }
        expect(games).toBeGreaterThan(0);
      },
    );

    it('an opponent and an ally are read from the squads of the games', async () => {
      const games = await t
        .model('Game')
        .find({ status: 'published', deletedAt: null })
        .lean();
      const teamsOf = (g: any, id: string) => [
        ...new Set(
          g.statistics
            .filter((s: any) => String(s.playerId) === id)
            .map((s: any) => String(s.teamId)),
        ),
      ];
      let checked = 0;
      for (const id of [...stored.keys()].slice(0, 10)) {
        const { ancient } = (await profileOf(id, 'all')).body.data;
        for (const [list, same] of [
          [ancient.opponents, false],
          [ancient.allies, true],
        ] as const) {
          for (const pair of list) {
            const met = games.filter(g => {
              const [mine, theirs] = [id, pair.playerId].map(p =>
                teamsOf(g, p),
              );
              return (
                mine.length === 1 &&
                theirs.length === 1 &&
                (mine[0] === theirs[0]) === same
              );
            });
            expect(pair.games).toBe(met.length);
            expect(pair.games).toBeGreaterThanOrEqual(5);
            expect(pair.won).toBe(
              met.filter((g: any) => g.metadata.players[id].hasWon).length,
            );
            checked += 1;
          }
        }
      }
      expect(checked).toBeGreaterThan(0);
    });

    it('the positional system and the positions are of S26/27 only', async () => {
      const id = [...stored].find(
        ([, m]) => m?.bySeason?.['2026'] && m?.bySeason?.['2027'],
      )![0];
      const before = (await profileOf(id, '2026')).body.data;
      expect(before.positional).toBeNull();
      expect(before.positions).toEqual([]);
      const season = (await profileOf(id, '2027')).body.data;
      const career = (await profileOf(id, 'all')).body.data;
      expect(season.positional).not.toBeNull();
      expect(career.positional).toEqual(season.positional);
      expect(sum(season.positions.map((p: any) => p.games))).toBeGreaterThan(0);
      for (const axis of career.ancient.style) {
        expect(axis.value).toBeGreaterThanOrEqual(0);
        expect(axis.value).toBeLessThanOrEqual(1);
        expect(axis.average).toBeLessThanOrEqual(1);
      }
      expect(career.ancient.style).toHaveLength(6);
    });

    it('a stranger has nothing; a wrong id or season is refused', async () => {
      const [id] = stored.keys();
      const nobody = (await profileOf('0'.repeat(24), 'all')).body.data;
      expect(nobody.ancient.style).toEqual([]);
      expect(pairs(nobody.ancient)).toEqual([]);
      expect((await profileOf('nobody', 'all')).status).toBe(400);
      expect((await profileOf(id)).status).toBe(400);
      expect((await profileOf(id, '26-27')).status).toBe(400);
    });
  });

  describe('GET /stats/compare: two players side by side (S10.59)', () => {
    const compare = (query: Record<string, string>) =>
      t.api().get('/rest/stats/compare').query(query);

    it('the meetings are the games of the squads, the captains those of the stored career', async () => {
      const games = await t
        .model('Game')
        .find({ status: 'published', deletedAt: null })
        .lean();
      const teamOf = (g: any, id: string) => {
        const teams = new Set(
          g.statistics
            .filter((s: any) => String(s.playerId) === id)
            .map((s: any) => String(s.teamId)),
        );
        return teams.size === 1 ? [...teams][0] : null;
      };
      const captains = [...stored]
        .filter(([, m]) => m?.byCareer?.captainedGamesIds?.length)
        .map(([id]) => id)
        .slice(0, 4);
      expect(captains.length).toBeGreaterThan(1);
      let met = 0;
      for (const a of captains)
        for (const b of captains) {
          if (a === b) continue;
          const res = await compare({ a, b, season: 'all' });
          expect(res.status).toBe(200);
          const { ancient } = res.body.data;
          const both = games.filter(g => teamOf(g, a) && teamOf(g, b));
          const rivals = both.filter(g => teamOf(g, a) !== teamOf(g, b));
          expect(ancient.against.games).toBe(rivals.length);
          expect(ancient.together.games).toBe(both.length - rivals.length);
          expect(ancient.against.won).toBe(
            rivals.filter((g: any) => g.metadata.players[a].hasWon).length,
          );
          expect(ancient.last).toHaveLength(Math.min(5, both.length));
          const led = stored.get(a).byCareer.captainedGamesIds.map(String);
          const theirs = stored.get(b).byCareer.captainedGamesIds.map(String);
          expect(
            ancient.captains.a.first.games + ancient.captains.a.second.games,
          ).toBe(led.length);
          expect(ancient.captains.meetings.games).toBe(
            led.filter((id: string) => theirs.includes(id)).length,
          );
          met += ancient.captains.meetings.games;
        }
      expect(met).toBeGreaterThan(0);
    });

    it('the style of both is the one on their own pages (S10.223)', async () => {
      const [a, b] = [...stored]
        .filter(([, m]) => m?.bySeason?.['2027'])
        .map(([id]) => id);
      const { ancient, positional } = (await compare({ a, b, season: '2027' }))
        .body.data;
      for (const [side, id] of [
        ['a', a],
        ['b', b],
      ]) {
        const own = (
          await t
            .api()
            .get(`/rest/stats/players/${id}/profile`)
            .query({ season: '2027' })
        ).body.data;
        expect(own.ancient.style).toHaveLength(6);
        expect(ancient.style[side]).toEqual(own.ancient.style);
        expect(positional.style[side]).toEqual(own.positional.style);
      }
    });

    it('the positional system is of S26/27 only', async () => {
      const [a, b] = [...stored]
        .filter(([, m]) => m?.bySeason?.['2026'] && m?.bySeason?.['2027'])
        .map(([id]) => id);
      const of = async (season: string) =>
        (await compare({ a, b, season })).body.data;
      expect((await of('2026')).positional).toBeNull();
      expect((await of('2027')).positional).not.toBeNull();
      expect((await of('all')).positional).toEqual(
        (await of('2027')).positional,
      );
    });

    it('refuses one player twice, a wrong id and a wrong season', async () => {
      const [a, b] = stored.keys();
      for (const query of [
        { a, b: a, season: 'all' },
        { a, b: 'nobody', season: 'all' },
        { a, season: 'all' },
        { a, b },
        { a, b, season: '26-27' },
      ] as Record<string, string>[])
        expect((await compare(query)).status).toBe(400);
    });
  });

  it('GET /stats/seasons: every published game is a win of one draft or a draw (S10.193)', async () => {
    const res = await t.api().get('/rest/stats/seasons');
    expect(res.status).toBe(200);
    const games = await t
      .model('Game')
      .find({ status: 'published', deletedAt: null })
      .lean();
    const seasons = [...new Set(games.map((g: any) => g.season))].sort(
      (a: any, b: any) => b - a,
    );
    expect(res.body.data.map((s: any) => s.season)).toEqual(seasons);
    for (const row of res.body.data) {
      const played = games.filter((g: any) => g.season === row.season);
      expect(row.first + row.draws + row.second).toBe(played.length);
      expect(row.first).toBe(
        played.filter((g: any) => g.metadata.isTeamFromFirstDraftWon).length,
      );
      expect(row.second).toBe(
        played.filter((g: any) => g.metadata.isTeamFromSecondDraftWon).length,
      );
    }
  });

  it('refuses a period that ends before it starts, or a round that is not one', async () => {
    expect((await range({ from: '2027-5', to: '2027-1' })).status).toBe(400);
    expect((await range({ from: '27-5' })).status).toBe(400);
    expect((await range({ to: '2027-54' })).status).toBe(400);
  });
});
