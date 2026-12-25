// A period of the statistics (GLOSSARY «Период»): the published games from one round to
// another, summed by the same rules as a season.
import {
  METADATA_BY_GAME_DEFAULT,
  METADATA_COMMON_TOTALS_GAME_DEFAULT,
  METADATA_DEFAULT,
} from './metadata.js';
import {
  mainRoles,
  mainSides,
  parseRound,
  playerSeasonGames,
  rangePlayersMetadata,
  withinRange,
  type RangeGameInput,
} from './player-range-metadata.js';
import { accumulatePlayerSeasonMetadata } from './player-season-metadata.js';

const row = (over: Record<string, unknown> = {}) =>
  ({
    ...METADATA_BY_GAME_DEFAULT,
    ...METADATA_COMMON_TOTALS_GAME_DEFAULT,
    asFirstDraft: true,
    ...over,
  }) as any;

const ancientWin = {
  hasWon: true,
  totalGoalsByFoot: 1,
  totalGoals: 1,
  ancient: { totalPoints: 1, plusMinus: 2, lastResult: 1, outcome: 'W' },
};

const game = (
  season: number,
  number: number,
  players: Record<string, ReturnType<typeof row>>,
): RangeGameInput => ({
  id: `${season}-${number}`,
  season,
  number,
  metadata: {
    scoreFirstDraft: 3,
    scoreSecondDraft: 1,
    captainFirstDraft: 'cap-a',
    captainSecondDraft: 'cap-b',
    players,
  },
});

const before = (number: number, over = {}) =>
  game(2026, number, {
    anna: row({ ...ancientWin, positional: null, ...over }),
  });
const after = (number: number, over = {}) =>
  game(2027, number, {
    anna: row({
      ...ancientWin,
      positional: { totalPoints: 5, plusMinus: 2, lastResult: 1, outcome: 'W' },
      ...over,
    }),
    boris: row({
      asFirstDraft: false,
      asSecondDraft: true,
      hasLose: true,
      ancient: { totalPoints: 0, plusMinus: -2, lastResult: -1, outcome: 'L' },
      positional: {
        totalPoints: -1,
        plusMinus: -2,
        lastResult: -1,
        outcome: 'L',
      },
    }),
  });

describe('parseRound and withinRange', () => {
  it('reads a round as the season (its end year) and the week', () => {
    expect(parseRound('2027-4')).toEqual({ season: 2027, number: 4 });
    expect(parseRound('2026-53')).toEqual({ season: 2026, number: 53 });
  });

  it('refuses what is not a round', () => {
    for (const bad of ['', '2027', '27-4', '2027-0', '2027-54', '2027-4x'])
      expect(parseRound(bad)).toBeNull();
  });

  it('keeps the rounds between the ends, both ends included, across seasons', () => {
    const from = { season: 2026, number: 50 };
    const to = { season: 2027, number: 2 };
    expect(withinRange({ season: 2026, number: 50 }, from, to)).toBe(true);
    expect(withinRange({ season: 2027, number: 1 }, from, to)).toBe(true);
    expect(withinRange({ season: 2027, number: 2 }, from, to)).toBe(true);
    expect(withinRange({ season: 2026, number: 49 }, from, to)).toBe(false);
    expect(withinRange({ season: 2027, number: 3 }, from, to)).toBe(false);
  });
});

describe('rangePlayersMetadata', () => {
  it('a player gets what the season gives for the same games, in the order of the rounds', () => {
    const games = [after(2), before(30), after(1)];
    const ordered = [before(30), after(1), after(2)];
    const expected = ordered.reduce(
      (season, g) =>
        accumulatePlayerSeasonMetadata(season, g.metadata.players.anna, g),
      METADATA_DEFAULT,
    );

    const result = rangePlayersMetadata(games);

    expect(result.anna).toEqual(expected);
    expect(result.anna.gamesIds).toEqual(['2026-30', '2027-1', '2027-2']);
    expect(result.boris.totalGames).toBe(2);
  });

  it('games before S26/27 give no positional block (S10.133)', () => {
    const result = rangePlayersMetadata([before(1), before(2)]);
    expect(result.anna.ancientRatingSystem.totalPoints).toBe(2);
    expect(result.anna).not.toHaveProperty('positionalRatingSystem');
  });

  it('a mixed period counts the positional system by the games of S26/27 only', () => {
    const result = rangePlayersMetadata([before(52), after(1)]);
    expect(result.anna.totalGames).toBe(2);
    expect(result.anna.ancientRatingSystem.totalPoints).toBe(2);
    expect(result.anna.positionalRatingSystem).toMatchObject({
      totalPoints: 5,
      gamesOutcomes: ['W'],
    });
  });

  it('a period without games has no players', () => {
    expect(rangePlayersMetadata([])).toEqual({});
  });
});

describe('mainRoles: the role a player started with most often in the period', () => {
  const g = (number: number, role: string | null, season = 2027) =>
    game(season, number, {
      anna: row({
        hasPosition: role,
        positional:
          season >= 2027
            ? { totalPoints: 0, plusMinus: 0, lastResult: 0, outcome: 'D' }
            : null,
      }),
    });

  it('takes the most frequent starting role', () => {
    expect(mainRoles([g(1, 'DEF'), g(2, 'GK'), g(3, 'DEF')])).toEqual({
      anna: 'DEF',
    });
  });

  it('a tie goes to the role of the latest game', () => {
    expect(mainRoles([g(2, 'GK'), g(1, 'DEF')])).toEqual({ anna: 'GK' });
  });

  it('games before S26/27 have no roles: no main role (S10.127)', () => {
    expect(mainRoles([g(1, 'DEF', 2026)])).toEqual({ anna: null });
  });
});

describe('mainSides: the side of the main role a player started on most often', () => {
  const g = (number: number, role: string, detail: string | null) =>
    game(2027, number, {
      anna: row({
        hasPosition: role,
        hasPositionDetail: detail,
        positional: {
          totalPoints: 0,
          plusMinus: 0,
          lastResult: 0,
          outcome: 'D',
        },
      }),
    });

  it('counts only the games of the main role, a tie to the latest', () => {
    const games = [
      g(1, 'DEF', 'SEA'),
      g(2, 'MID', 'DUNE'),
      g(3, 'DEF', 'DUNE'),
      g(4, 'DEF', 'SEA'),
    ];
    expect(mainSides(games, mainRoles(games))).toEqual({ anna: 'SEA' });
    const tie = [g(1, 'DEF', 'SEA'), g(2, 'DEF', 'DUNE')];
    expect(mainSides(tie, mainRoles(tie))).toEqual({ anna: 'DUNE' });
  });

  it('no side without one: a goalkeeper, or no main role', () => {
    const games = [g(1, 'GK', null)];
    expect(mainSides(games, mainRoles(games))).toEqual({ anna: null });
    expect(mainSides(games, { anna: null })).toEqual({ anna: null });
  });
});

describe('playerSeasonGames: the points of each game of a season (S10.162)', () => {
  it('gives the games of the player in the season, by number, in both systems', () => {
    const games = [after(3), before(30), after(1), game(2027, 2, {})];
    expect(playerSeasonGames(games, 'boris', 2027)).toEqual([
      {
        id: '2027-1',
        number: 1,
        ancient: { totalPoints: 0, outcome: 'L' },
        positional: { totalPoints: -1, outcome: 'L' },
      },
      {
        id: '2027-3',
        number: 3,
        ancient: { totalPoints: 0, outcome: 'L' },
        positional: { totalPoints: -1, outcome: 'L' },
      },
    ]);
    expect(playerSeasonGames(games, 'nobody', 2027)).toEqual([]);
  });

  it('a season before S26/27 has no positional system', () => {
    expect(playerSeasonGames([before(30)], 'anna', 2026)).toEqual([
      {
        id: '2026-30',
        number: 30,
        ancient: { totalPoints: 1, outcome: 'W' },
        positional: null,
      },
    ]);
  });

  it('a game calculated before the systems were apart counts as in its season', () => {
    const old = before(5, {
      ancient: undefined,
      positional: undefined,
      hasPosition: 'DEF',
      totalAssists: 1,
      totalGoalsByHead: 1,
    });
    const season = rangePlayersMetadata([old]).anna;
    const [row] = playerSeasonGames([old], 'anna', 2026);
    expect(row.ancient.totalPoints).toBe(
      season.ancientRatingSystem.totalPoints,
    );
    expect(row.positional?.totalPoints).toBe(
      season.positionalRatingSystem?.totalPoints,
    );
    expect(row.ancient.outcome).toBe('W');
  });
});
