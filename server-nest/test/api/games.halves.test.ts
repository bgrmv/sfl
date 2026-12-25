// Halves through the layers (S10.104, S10.107, S10.110, S10.112; docs/specs/halves.md): a game
// S26/27 is saved and published by the API, the metadata of the game and the season of the
// player have the numbers of the examples H-xx in both systems; the checks P-xx stop the
// publication; a revoke takes the numbers back.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  confirmTwice,
  createPlayers,
  gameBody,
  revokeGame,
  stat,
  TEAM_RED,
  TEAM_WHITE,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

const W = TEAM_WHITE.id; // the first draft: Red of the spec
const R = TEAM_RED.id; // Blue of the spec
const half = (position: string | null) =>
  position ? { position, positionDetail: null } : null;

describe('API: halves of a game S26/27', () => {
  let t: TestApp;
  /** c1, c2: the captains who score; p: the player of the example */
  let c1: string, c2: string, p: string;
  let number = 0;

  beforeAll(async () => {
    t = await createTestApp();
    [c1, c2, p] = (await createPlayers(t, 3)).map(x => x.id);
  });
  afterAll(() => t.close());

  const save = async (body: Record<string, unknown>) =>
    await t
      .api()
      .post('/rest/games')
      .set('Authorization', bearer(t))
      .send(body);
  const seasonOf = async (playerId: string, season = 2027) =>
    (
      await t
        .api()
        .get(`/rest/players/${playerId}`)
        .set('Authorization', bearer(t))
    ).body.data.metadata.bySeason[String(season)];
  const numbers = (system: Record<string, number>) => [
    system.totalPoints,
    system.plusMinus,
    system.lastResult,
  ];

  /**
   * H-10: p switched team, 1st half White DEF, 2nd Red MID, 1 assist for Red.
   * 2:1 (2:0, 0:1): ANCIENT 1 / +1 / 0, POSITIONAL 3.5 / +3 / +1.
   */
  const switchGame = (overrides: Record<string, unknown> = {}) =>
    gameBody([c1, c2], {
      number: ++number,
      season: 2027,
      playedAt: '2027-01-09T10:00:00.000Z',
      status: 'draft',
      halfTimeAfter: 2,
      events: [
        { n: 1, kind: 'goal', teamId: W, authorId: c1, assistIds: [] },
        { n: 2, kind: 'goal', teamId: W, authorId: c1, assistIds: [] },
        { n: 3, kind: 'goal', teamId: R, authorId: c2, assistIds: [p] },
      ],
      statistics: [
        stat(c1, W, {
          isCaptain: true,
          // From S26/27 a game needs an MVP (S10.157)
          isMVP: true,
          goalsByFoot: 2,
          halves: [half('GK'), half('GK')],
        }),
        // One goalkeeper in each team in each half (P-10, S10.130)
        stat(c2, R, {
          isCaptain: true,
          goalsByFoot: 1,
          halves: [half('GK'), half('GK')],
        }),
        stat(p, W, { isDual: true, halves: [half('DEF'), null] }),
        stat(p, R, { isDual: true, assists: 1, halves: [null, half('MID')] }),
      ],
      ...overrides,
    });

  it('H-10 the server derives the starting position and counts both systems', async () => {
    const res = await save(switchGame());
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const rows = res.body.data.statistics.filter(
      (s: { playerId: string }) => s.playerId === p,
    );
    expect(rows.map((r: { position: string }) => r.position)).toEqual([
      'DEF',
      'MID',
    ]);
    expect(res.body.data.halfTimeAfter).toBe(2);

    const player = res.body.data.metadata.players[p];
    expect(numbers(player.ancient)).toEqual([1, 3, 1]);
    expect(numbers(player.positional)).toEqual([3.5, 3, 1]);

    const published = await confirmTwice(t, res.body.data.id);
    expect(published.status, JSON.stringify(published.body)).toBe(201);
    const season = await seasonOf(p);
    expect(numbers(season.ancientRatingSystem)).toEqual([1, 3, 1]);
    expect(numbers(season.positionalRatingSystem)).toEqual([3.5, 3, 1]);

    // A revoke returns the season to the numbers before the game
    expect((await revokeGame(t, res.body.data.id)).status).toBeLessThan(300);
    const after = await seasonOf(p);
    expect(
      numbers(
        after?.positionalRatingSystem ?? {
          totalPoints: 0,
          plusMinus: 0,
          lastResult: 0,
        },
      ),
    ).toEqual([0, 0, 0]);
  });

  it('H-06 an injury in the 2nd half: POSITIONAL counts only the 1st half', async () => {
    // 3:1 (1:0, 2:1), p is the keeper of White, injured in the 2nd half
    const body = gameBody([c1, c2], {
      number: ++number,
      season: 2027,
      playedAt: '2027-01-16T10:00:00.000Z',
      status: 'draft',
      halfTimeAfter: 1,
      events: [
        { n: 1, kind: 'goal', teamId: W, authorId: c1, assistIds: [] },
        { n: 2, kind: 'goal', teamId: W, authorId: c1, assistIds: [] },
        { n: 3, kind: 'goal', teamId: W, authorId: c1, assistIds: [] },
        { n: 4, kind: 'goal', teamId: R, authorId: c2, assistIds: [] },
      ],
      statistics: [
        stat(c1, W, {
          isCaptain: true,
          isMVP: true,
          goalsByFoot: 3,
          halves: [half('FWD'), half('FWD')],
        }),
        // One goalkeeper in each team in each half (P-10, S10.130)
        stat(c2, R, {
          isCaptain: true,
          goalsByFoot: 1,
          halves: [half('GK'), half('GK')],
        }),
        stat(p, W, { halves: [half('GK'), half('GK')], injuredInHalf: 2 }),
      ],
    });
    const res = await save(body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const player = res.body.data.metadata.players[p];
    expect(numbers(player.ancient)).toEqual([0, 2, 1]);
    expect(numbers(player.positional)).toEqual([2, 1, 0.5]);
    expect((await confirmTwice(t, res.body.data.id)).status).toBe(201);
  });

  describe('checks before the publication', () => {
    const refusal = async (body: Record<string, unknown>) => {
      const saved = await save(body);
      expect(saved.status, JSON.stringify(saved.body)).toBe(201);
      const res = await confirmTwice(t, saved.body.data.id);
      return { status: res.status, message: JSON.stringify(res.body) };
    };

    it('P-01 a game S26/27 without the half-time divider is not published', async () => {
      const { status, message } = await refusal(
        switchGame({ halfTimeAfter: null }),
      );
      expect(status).toBe(400);
      expect(message).toContain('Mark the half-time');
    });

    it('P-02 the divider after more goals than the game has is refused on save', async () => {
      const saved = await save(
        switchGame({ halfTimeAfter: 4, status: 'published' }),
      );
      expect(saved.status).toBe(400);
    });

    it('P-06 a player who left after the 1st half without an injury', async () => {
      const body = switchGame();
      (body.statistics as Record<string, unknown>[]).splice(3, 1);
      (body.events as { assistIds: string[] }[])[2].assistIds = [];
      const { status, message } = await refusal(body);
      expect(status).toBe(400);
      expect(message).toContain('left after the 1st half');
    });

    it('a game before S26/27 is not checked by halves', async () => {
      const body = gameBody([c1, c2], {
        number: ++number,
        season: 2026,
        status: 'draft',
      });
      const saved = await save(body);
      expect(saved.status).toBe(201);
      expect((await confirmTwice(t, saved.body.data.id)).status).toBe(201);
      // An old row gets both halves in its position
      expect(saved.body.data.statistics[0].halves).toEqual([
        half('GK'),
        half('GK'),
      ]);
    });
  });
});
