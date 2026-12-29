import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gameEventViolations, gameRuleViolations } from '@sfl/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedDev, type SeedSummary } from '../../src/seed/dev-seed';
import { createTestApp, type TestApp } from '../helpers/test-app';

// `pnpm seed:dev` (src/seed): the same league on every run

const COLLECTIONS = [
  'Role',
  'User',
  'Team',
  'Player',
  'Game',
  'Comment',
  'Media',
  'Tag',
] as const;

describe('seed:dev', { timeout: 180_000 }, () => {
  let ctx: TestApp;
  let mediaDir: string;
  let first: SeedSummary;
  const snapshot = async () => {
    const out: Record<string, unknown[]> = {};
    for (const name of COLLECTIONS) {
      out[name] = JSON.parse(
        JSON.stringify(
          await ctx.model(name).find().sort({ _id: 1 }).lean().exec(),
        ),
      );
    }
    return out;
  };
  let afterFirst: Record<string, unknown[]>;

  beforeAll(async () => {
    ctx = await createTestApp();
    mediaDir = mkdtempSync(join(tmpdir(), 'sfl-seed-media-'));
    first = await seedDev(ctx.app, { mediaDir });
    afterFirst = await snapshot();
  });
  afterAll(async () => {
    await ctx.close();
    rmSync(mediaDir, { recursive: true, force: true });
  });

  it('gives exactly the same database on the second run', async () => {
    const second = await seedDev(ctx.app, { mediaDir });

    expect(second).toEqual(first);
    expect(await snapshot()).toEqual(afterFirst);
  });

  it('is a league with enough of everything', () => {
    expect(first.games).toBeGreaterThanOrEqual(60);
    expect(first.players).toBeGreaterThanOrEqual(40);
    expect(Object.keys(first.seasons)).toHaveLength(4);
    expect(first.gamesByStatus).toMatchObject({
      published: expect.any(Number),
      draft: 2,
      review: 1,
      skipped: 1,
      new: 1,
    });
    expect(first.comments).toBeGreaterThan(0);
    expect(first.media).toBeGreaterThan(0);
  });

  it('has an album with every case, tags and avatars (S15.13)', async () => {
    const media = (await ctx.model('Media').find().lean().exec()) as any[];
    const has = (fits: (m: any) => boolean) =>
      expect(media.some(fits), String(fits)).toBe(true);
    expect(media.length).toBeGreaterThan(24); // more than one page
    has(m => m.kind === 'video' && m.source === 'youtube' && m.videoId);
    has(m => m.status === 'hidden');
    has(m => !m.gameId && m.season);
    has(m => !m.gameId && m.season === null);
    has(m => !m.tagIds?.length);
    has(m => m.playerIds.length > 1);
    expect(new Set(media.map(m => m.season)).size).toBe(5);
    for (const m of media) {
      expect(m.variants.length, m.caption).toBeGreaterThan(0);
      expect(existsSync(join(mediaDir, m.file)), m.file).toBe(true);
    }

    const tags = (await ctx.model('Tag').find().lean().exec()) as any[];
    expect(tags.length).toBe(first.tags);
    for (const tag of tags) {
      const uses = await Promise.all(
        ['Game', 'Player', 'Media'].map(name =>
          ctx.model(name).countDocuments({ tagIds: tag._id }),
        ),
      );
      expect(Math.max(...uses), tag.label).toBeGreaterThan(0);
    }

    const player = (await ctx
      .model('Player')
      .findOne({ photo: { $exists: true } })
      .lean()
      .exec()) as any;
    expect(existsSync(join(mediaDir, `${player.photo}-256.webp`))).toBe(true);
    // Some keep the letters
    expect(await ctx.model('Player').exists({ photo: null })).not.toBeNull();
    expect(
      await ctx.model('User').exists({ avatar: /^avatars\// }),
    ).not.toBeNull();
  });

  it('has S26/27 with everything the halves can hold (S10.131)', async () => {
    const games = (await ctx
      .model('Game')
      .find({
        season: 2027,
        status: { $in: ['published', 'review', 'draft'] },
      })
      .lean()
      .exec()) as any[];
    const rows = games.flatMap(g => g.statistics) as any[];
    const halves = rows.map(r => r.halves ?? []);
    const role = (h: any) => h?.position ?? null;

    expect(games.length).toBeGreaterThanOrEqual(10);
    // The half-time and the order of the goals in every game (P-01, P-09)
    for (const g of games) {
      expect(g.halfTimeAfter, `#${g.number}`).not.toBeNull();
      expect(g.events, `#${g.number}`).toBeDefined();
    }
    // Positions with directions, another position after the break
    expect(halves.some(h => h[0]?.positionDetail)).toBe(true);
    expect(
      halves.some(
        h =>
          h[0] &&
          h[1] &&
          (role(h[0]) !== role(h[1]) ||
            h[0].positionDetail !== h[1].positionDetail),
      ),
    ).toBe(true);
    // A new goalkeeper for the 2nd half
    expect(
      halves.some(h => role(h[0]) === 'GK' && h[1] && role(h[1]) !== 'GK'),
    ).toBe(true);
    // Injuries in the 1st half and in the 2nd, a transfer
    expect(rows.some(r => r.injuredInHalf === 1)).toBe(true);
    expect(rows.some(r => r.injuredInHalf === 2)).toBe(true);
    expect(rows.some(r => r.isDual)).toBe(true);
    // Medals of MVP, gold to bronze, one at least in every game (S10.157)
    for (const place of [1, 2, 3]) {
      expect(rows.some(r => r.mvpPlace === place)).toBe(true);
    }
    expect(games.every(g => g.statistics.some((r: any) => r.mvpPlace))).toBe(
      true,
    );
    // The story with its author, the note of the staff and the to-do list of the draft
    expect(games.some(g => g.description && g.storyAuthorId)).toBe(true);
    const draft = games.find(g => g.status === 'draft' && g.todos?.length);
    expect(draft?.staffNote).toBeTruthy();
    expect(draft?.todos.some((t: any) => !t.doneAt)).toBe(true);
    // One is about a player and one about a goal of this game (S10.100)
    const about = draft?.todos.find((t: any) => t.playerId)?.playerId;
    expect(draft?.statistics.map((s: any) => String(s.playerId))).toContain(
      String(about),
    );
    expect(draft?.todos.some((t: any) => t.goal === 1)).toBe(true);
  });

  it('records penalties and own goals from S26/27 only, as the league did (owner 2026-12-22)', async () => {
    const games = (await ctx.model('Game').find().lean().exec()) as any[];
    const kinds = (old: boolean) =>
      games
        .filter(g => g.season < 2027 === old)
        .flatMap(g => g.statistics)
        .reduce(
          (acc, s) => ({
            head: acc.head + (s.goalsByHead ?? 0),
            pen: acc.pen + (s.goalsByPenalty ?? 0),
            own: acc.own + (s.goalsByOwn ?? 0),
            injured: acc.injured + (s.injuredInHalf ? 1 : 0),
          }),
          { head: 0, pen: 0, own: 0, injured: 0 },
        );
    const before = kinds(true);
    expect(before.head).toBeGreaterThan(0);
    expect(before).toMatchObject({ pen: 0, own: 0, injured: 0 });
    const after = kinds(false);
    expect(after.pen).toBeGreaterThan(0);
    expect(after.own).toBeGreaterThan(0);
    const attacks = games
      .flatMap(g => g.events ?? [])
      .filter(e => e.kind === 'penalty' || e.kind === 'own')
      .map(e => e.attack);
    expect(new Set(attacks)).toEqual(new Set(['foot', 'head']));
  });

  it('has drafts of two authors: Games on review shows my pending and to confirm', async () => {
    const drafts = (await ctx
      .model('Game')
      .find({ status: 'draft' })
      .lean()
      .exec()) as any[];
    expect(new Set(drafts.map(g => g.createdBy)).size).toBe(2);
    for (const g of drafts) expect(g.editors).toEqual([g.createdBy]);
  });

  it('has a game on review with the vote of its creator (S10.142)', async () => {
    const onReview = (await ctx
      .model('Game')
      .find({ status: 'review' })
      .lean()
      .exec()) as any[];
    expect(onReview).toHaveLength(1);
    expect(onReview[0].confirmations.map((c: any) => c.accountId)).toEqual([
      onReview[0].createdBy,
    ]);
  });

  it('has an admin, no passwords and no emails (S8.19)', async () => {
    const admin = await ctx.model('Role').findOne({ name: 'ADMIN' }).lean();
    // The seed replaces every user, the ones of the test app too
    const users = (await ctx.model('User').find().lean().exec()) as any[];

    expect(
      users.some(u =>
        u.roles.some((r: unknown) => String(r) === String(admin!._id)),
      ),
    ).toBe(true);
    for (const user of users) {
      expect(user).not.toHaveProperty('password');
      expect(user).not.toHaveProperty('email');
    }
  });

  it('has squads, rules and a score that agree with the goals in every game', async () => {
    const games = (await ctx.model('Game').find().lean().exec()) as any[];
    const players = (await ctx.model('Player').find().lean().exec()) as any[];
    const playerIds = new Set(players.map(p => String(p._id)));

    for (const game of games) {
      const label = `S${game.season}/${game.number}`;
      if (game.status === 'skipped' || game.status === 'new') {
        expect(game.statistics, label).toHaveLength(0);
        continue;
      }
      const stats = game.statistics.map((s: any) => ({
        ...s,
        playerId: String(s.playerId),
        teamId: String(s.teamId),
      }));
      const teams = game.teams.map((t: any) => ({ id: String(t.id) }));
      expect(stats.length, label).toBeGreaterThanOrEqual(10);
      expect(
        stats.every((s: any) => playerIds.has(s.playerId)),
        label,
      ).toBe(true);
      expect(
        gameRuleViolations({
          status: 'published' as never,
          season: game.season,
          teams,
          statistics: stats,
          halfTimeAfter: game.halfTimeAfter,
          events: game.events,
        }).filter(
          // Published before the half-time and the order were needed (S10.225)
          v => game.events || !['P-01', 'P-09'].includes(v.rule),
        ),
        label,
      ).toEqual([]);
      if (game.events) {
        expect(
          gameEventViolations({
            teams,
            statistics: stats,
            events: game.events,
          }),
          label,
        ).toEqual([]);
      }

      // The scoreboard: a head goal weighs 2, an own goal is a goal of the rival
      const score = [0, 0];
      for (const s of stats) {
        const side = s.teamId === teams[0].id ? 0 : 1;
        score[side] += s.goalsByFoot + 2 * s.goalsByHead + s.goalsByPenalty;
        score[1 - side] += s.goalsByOwn;
      }
      // A penalty or an own goal after a header weighs 2 (S10.222)
      for (const e of game.events ?? []) {
        if (e.attack === 'head') score[e.teamId === teams[0].id ? 0 : 1]++;
      }
      expect(game.metadata.score, label).toEqual(score);
      expect(game.metadata.totalGoals, label).toBe(score[0] + score[1]);
      expect(
        game.metadata.captainFirstDraft && game.metadata.captainSecondDraft,
        label,
      ).toBeTruthy();
      expect(Object.keys(game.metadata.players), label).toHaveLength(
        new Set(stats.map((s: any) => s.playerId)).size,
      );
    }
  });

  it('counts only published games in the seasons and the career of the players', async () => {
    const games = (await ctx.model('Game').find().lean().exec()) as any[];
    const players = (await ctx.model('Player').find().lean().exec()) as any[];

    const published = (season?: number) =>
      games.filter(
        g => g.status === 'published' && (!season || g.season === season),
      );
    const total = (playerId: string, field: string, season?: number) =>
      published(season).reduce(
        (sum, g) => sum + (g.metadata.players[playerId]?.[field] ?? 0),
        0,
      );
    const played = (playerId: string, season?: number) =>
      published(season).filter(g => g.metadata.players[playerId]).length;

    expect(
      players.filter(p => p.metadata?.byCareer).length,
    ).toBeGreaterThanOrEqual(40);
    for (const player of players) {
      const id = String(player._id);
      const { bySeason = {}, byCareer } = player.metadata ?? {};
      for (const season of Object.keys(bySeason)) {
        expect(bySeason[season].totalGoals, id).toBe(
          total(id, 'totalGoals', Number(season)),
        );
        expect(bySeason[season].totalGames, id).toBe(
          played(id, Number(season)),
        );
      }
      expect(byCareer?.totalGoals ?? 0, id).toBe(total(id, 'totalGoals'));
      expect(byCareer?.totalGames ?? 0, id).toBe(played(id));
    }
  });
});
