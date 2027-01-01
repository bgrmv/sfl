import { describe, expect, it } from 'vitest';

import {
  FORECAST_PRIOR_GAMES,
  FORECAST_SCALE,
  careerFormOf,
  exposureOf,
  expectedPercent,
  formAfterGame,
  formsBefore,
  forecastsOf,
  gameForecast,
  isUpset,
  UPSET_GAP,
  gameShare,
  leagueMean,
  matchPercent,
  playerStrength,
  realPercent,
  teamGamePoints,
  type CareerForm,
  type ForecastPlayer,
} from './forecast.js';
import {
  calculateGameMetadata,
  calculatePlayerGameResultMetadata,
  type GameInput,
} from './game-metadata.js';
import type { IPlayerMetadata } from './metadata.js';

const form = (games: number, points: number, injured = 0): CareerForm => ({
  games,
  points,
  injured,
});
const squad = (teamId: string, ...forms: CareerForm[]): ForecastPlayer[] =>
  forms.map(f => ({ teamId, form: f, share: 1 }));

describe('exposure (GLOSSARY: Экспозиция)', () => {
  it('a game is 1, a game with an injury half of it', () => {
    expect(exposureOf(form(10, 0))).toBe(10);
    expect(exposureOf(form(10, 0, 2))).toBe(9);
  });

  it('the share of a row in this game: a transfer half for each team, an injury by its half', () => {
    expect(gameShare({}, 'ancient')).toBe(1);
    expect(gameShare({ isDual: true }, 'ancient')).toBe(0.5);
    expect(gameShare({ isDual: true }, 'positional')).toBe(0.5);
    // ANCIENT knows no injuries
    expect(gameShare({ injuredInHalf: 1 }, 'ancient')).toBe(1);
    expect(gameShare({ injuredInHalf: 1 }, 'positional')).toBe(0.25);
    expect(gameShare({ injuredInHalf: 2 }, 'positional')).toBe(0.75);
  });
});

describe('playerStrength (GLOSSARY: Сила игрока)', () => {
  it('a player without history is the league mean', () => {
    expect(playerStrength(form(0, 0), 2)).toBe(2);
  });

  it('few games pull to the mean, many games to his own points per game', () => {
    const k = FORECAST_PRIOR_GAMES;
    expect(playerStrength(form(2, 10), 2)).toBeCloseTo((10 + k * 2) / (2 + k));
    expect(playerStrength(form(200, 600), 2)).toBeCloseTo(
      (600 + k * 2) / (200 + k),
    );
  });

  it('points of the positional system may be negative: the strength too', () => {
    expect(playerStrength(form(20, -40), 0)).toBeLessThan(0);
  });

  it('the league mean is the points over the exposure of everybody', () => {
    expect(leagueMean([form(10, 20), form(10, 0, 4)])).toBeCloseTo(20 / 18);
    expect(leagueMean([])).toBe(0);
  });
});

describe('matchPercent: one curve for the forecast and the reality', () => {
  it('no difference is 50, the sign gives the side, the two make 100', () => {
    expect(matchPercent(0, 'ancient')).toBe(50);
    expect(matchPercent(3, 'ancient')).toBeGreaterThan(50);
    expect(matchPercent(3, 'ancient') + matchPercent(-3, 'ancient')).toBe(100);
  });

  it('a difference of one scale is about 73%', () => {
    expect(matchPercent(FORECAST_SCALE.ancient, 'ancient')).toBe(73);
    expect(matchPercent(FORECAST_SCALE.positional, 'positional')).toBe(73);
  });

  it('never a verdict: an enormous difference stays inside 1–99', () => {
    expect(matchPercent(1000, 'ancient')).toBe(99);
    expect(matchPercent(-1000, 'ancient')).toBe(1);
  });
});

describe('expectedPercent (GLOSSARY: Прогноз)', () => {
  const ids: [string, string] = ['a', 'b'];

  it('equal squads are 50/50, the swap of the teams mirrors it', () => {
    expect(
      expectedPercent(
        [...squad('a', form(10, 20)), ...squad('b', form(10, 20))],
        ids,
        2,
        'ancient',
      ),
    ).toEqual([50, 50]);
    const strong = [...squad('a', form(20, 80)), ...squad('b', form(20, 20))];
    const [a, b] = expectedPercent(strong, ids, 2, 'ancient');
    expect(a + b).toBe(100);
    expect(a).toBeGreaterThan(50);
    expect(expectedPercent(strong, ['b', 'a'], 2, 'ancient')).toEqual([b, a]);
  });

  it('seven equal players are stronger than six', () => {
    const p = form(10, 20);
    const [a] = expectedPercent(
      [...squad('a', p, p, p, p, p, p, p), ...squad('b', p, p, p, p, p, p)],
      ids,
      2,
      'ancient',
    );
    expect(a).toBeGreaterThan(50);
  });

  it('a transfer counts half for each team: two halves of one player balance out', () => {
    const p = form(10, 30);
    const players: ForecastPlayer[] = [
      ...squad('a', form(10, 20)),
      ...squad('b', form(10, 20)),
      { teamId: 'a', form: p, share: 0.5 },
      { teamId: 'b', form: p, share: 0.5 },
    ];
    expect(expectedPercent(players, ids, 2, 'ancient')).toEqual([50, 50]);
  });

  it('an injured player brings less', () => {
    const p = form(10, 40);
    const whole = expectedPercent(
      [...squad('a', p), ...squad('b', form(10, 20))],
      ids,
      2,
      'positional',
    )[0];
    const injured = expectedPercent(
      [{ teamId: 'a', form: p, share: 0.25 }, ...squad('b', form(10, 20))],
      ids,
      2,
      'positional',
    )[0];
    expect(injured).toBeLessThan(whole);
  });
});

describe('realPercent and teamGamePoints', () => {
  it('the points the teams made in the game, on the same curve', () => {
    expect(realPercent([9, 9], 'ancient')).toEqual([50, 50]);
    const [a, b] = realPercent([9, 5], 'ancient');
    expect([a + b, a > 50]).toEqual([100, true]);
  });

  it('team points: ANCIENT without own goals, POSITIONAL with them and the role bonus', () => {
    const game: GameInput = {
      season: 2026,
      teams: [{ id: 'a' }, { id: 'b' }],
      statistics: [
        {
          playerId: 'p1',
          teamId: 'a',
          goalsByFoot: 1,
          goalsByHead: 1,
          goalsByPenalty: 0,
          goalsByOwn: 0,
          assists: 1,
          position: 'FWD',
        },
        {
          playerId: 'p2',
          teamId: 'b',
          goalsByFoot: 0,
          goalsByHead: 0,
          goalsByPenalty: 0,
          goalsByOwn: 1,
          assists: 0,
          position: 'GK',
        },
      ] as never,
    };
    // a: 1 + 2 + 1 = 4; b: an own goal for a, nothing in ANCIENT
    expect(teamGamePoints(game, 'ancient')).toEqual([4, 0]);
    const [pa, pb] = teamGamePoints(game, 'positional');
    // POSITIONAL: the own goal is −1, the winner gets the bonus of his role, the loser loses it
    expect(pa).toBeGreaterThan(4);
    expect(pb).toBeLessThan(-1);
  });
});

describe('the snapshot of a game (S10.148)', () => {
  const row = (playerId: string, teamId: string, goalsByFoot = 0) => ({
    playerId,
    teamId,
    goalsByFoot,
    goalsByHead: 0,
    goalsByPenalty: 0,
    goalsByOwn: 0,
    assists: 0,
    isMVP: false,
    isDual: false,
    isCaptain: true,
    position: null,
    positionDetail: null,
  });
  const game = (season: number, goals: [number, number] = [2, 1]): GameInput =>
    ({
      season,
      teams: [{ id: 'A' }, { id: 'B' }],
      statistics: [row('a', 'A', goals[0]), row('b', 'B', goals[1])],
    }) as unknown as GameInput;
  const both = (f: CareerForm) => ({ ancient: f, positional: f });

  it('the form of a career: its games, points and injuries in the system', () => {
    const career = {
      totalGames: 3,
      ancientRatingSystem: { totalPoints: 7, gamesOutcomes: [1, 0, -1] },
      positionalRatingSystem: {
        totalPoints: 4.5,
        gamesOutcomes: [1],
        gamesInjured: [0],
      },
    } as unknown as IPlayerMetadata;

    expect(careerFormOf(career, 'ancient')).toEqual(form(3, 7));
    expect(careerFormOf(career, 'positional')).toEqual(form(1, 4.5, 1));
  });

  it('a career without outcomes counts its games in ANCIENT, a career without the positional system has none in it', () => {
    const career = {
      totalGames: 3,
      ancientRatingSystem: { totalPoints: 7 },
    } as unknown as IPlayerMetadata;

    expect(careerFormOf(career, 'ancient')).toEqual(form(3, 7));
    expect(careerFormOf(career, 'positional')).toEqual(form(0, 0));
    expect(careerFormOf(undefined, 'ancient')).toEqual(form(0, 0));
  });

  it('nobody has a career: the forecast is 50/50, the reality is what they made', () => {
    expect(gameForecast(game(2026), new Map())).toEqual({
      ancient: {
        expected: [50, 50],
        real: realPercent([2, 1], 'ancient'),
        points: { expected: [0, 0], real: [2, 1] },
      },
      winnerExpected: 50,
    });
  });

  it('the stronger career is expected to win, the mean is of the whole league', () => {
    const forms = new Map([
      ['a', both(form(10, 40))],
      ['b', both(form(10, 10))],
      ['c', both(form(30, 90))],
    ]);

    const { ancient } = gameForecast(game(2026, [0, 3]), forms);

    const players = [...squad('A', form(10, 40)), ...squad('B', form(10, 10))];
    expect(ancient.expected).toEqual(
      expectedPercent(players, ['A', 'B'], 140 / 50, 'ancient'),
    );
    expect(ancient.expected[0]).toBeGreaterThan(50);
    expect(ancient.real[0]).toBeLessThan(50);
  });

  it('the positional system is in it from S26/27 only', () => {
    expect(gameForecast(game(2026), new Map()).positional).toBeUndefined();
    expect(gameForecast(game(2027), new Map()).positional?.expected).toEqual([
      50, 50,
    ]);
  });

  it('the form grows by the contribution of a game, as the career does', () => {
    const input = game(2026);
    const metadata = calculateGameMetadata(input);
    const player = calculatePlayerGameResultMetadata('a', {
      ...input,
      metadata,
    });

    const after = formAfterGame(both(form(4, 10)), player, metadata);

    expect(after.ancient).toMatchObject({ ...form(5, 12), goals: 2 });
    // No positional system before S26/27
    expect(after.positional).toEqual(form(4, 10));
  });

  it('the points of the teams stand next to the percents (S10.236)', () => {
    const forms = new Map([
      ['a', both(form(10, 40))],
      ['b', both(form(10, 10))],
    ]);
    const { ancient } = gameForecast(game(2026, [0, 3]), forms);
    // (40 + 5 · 2.5) / 15 and (10 + 5 · 2.5) / 15
    expect(ancient.points).toEqual({ expected: [3.5, 1.5], real: [0, 3] });
  });
});

describe('the forecast by seasons (S10.236, GLOSSARY: Прогноз)', () => {
  const row = (
    playerId: string,
    teamId: string,
    goalsByFoot: number,
    isDual = false,
  ) => ({
    playerId,
    teamId,
    goalsByFoot,
    goalsByHead: 0,
    goalsByPenalty: 0,
    goalsByOwn: 0,
    assists: 0,
    isMVP: false,
    isDual,
    isCaptain: !isDual,
    position: null,
    positionDetail: null,
  });
  /** A played game of a against b with its metadata, as the base keeps it. */
  const played = (
    season: number,
    number: number,
    goals: [number, number],
    extra: ReturnType<typeof row>[] = [],
  ) => {
    const input = {
      season,
      teams: [{ id: 'A' }, { id: 'B' }],
      statistics: [row('a', 'A', goals[0]), row('b', 'B', goals[1]), ...extra],
    } as unknown as GameInput;
    const metadata = calculateGameMetadata(input);
    const players = Object.fromEntries(
      [...new Set(input.statistics.map(s => String(s.playerId)))].map(id => [
        id,
        calculatePlayerGameResultMetadata(id, { ...input, metadata }),
      ]),
    );
    return { ...input, season, number, metadata: { ...metadata, players } };
  };
  const expectedOf = (games: ReturnType<typeof played>[]) =>
    forecastsOf(games).map(f => f!.ancient.points!.expected);

  it('a game stands on the games before it only', () => {
    const first = played(2025, 1, [6, 0]);
    const [one, two] = expectedOf([first, played(2025, 2, [0, 6])]);
    expect(one).toEqual([0, 0]);
    // The mean is 3: (6 + 15) / 6 and (0 + 15) / 6
    expect(two).toEqual([3.5, 2.5]);
  });

  it('the previous season counts as whole, with every game of this one', () => {
    const games = [
      played(2025, 1, [6, 0]),
      played(2026, 1, [0, 6]),
      played(2026, 2, [1, 1]),
    ];
    const [, firstOfSeason, second] = expectedOf(games);
    expect(firstOfSeason).toEqual([3.5, 2.5]);
    // Both have 6 points in 2 games: last season weighs the same as this one
    expect(second).toEqual([3, 3]);
  });

  it('two seasons ago is forgotten', () => {
    const games = [
      played(2024, 1, [6, 0]),
      played(2025, 1, [2, 2]),
      played(2026, 1, [0, 0]),
    ];
    expect(expectedOf(games)[2]).toEqual([2, 2]);
    // A season without games between them is not skipped over
    expect(expectedOf([games[0], games[2]])[1]).toEqual([0, 0]);
  });

  it('the order of the list does not matter, a game without metadata gives nothing', () => {
    const games = [played(2025, 1, [6, 0]), played(2025, 2, [0, 6])];
    const empty = { ...played(2025, 3, [1, 1]), metadata: undefined };
    const [two, none, one] = forecastsOf([games[1], empty, games[0]]);
    expect([one, two]).toEqual(forecastsOf(games));
    expect(none).toBeNull();
  });

  it('a game ahead knows the same: last season and this one, nothing after it', () => {
    const games = [
      played(2026, 2, [0, 9]),
      played(2026, 1, [1, 0]),
      played(2025, 1, [6, 0]),
      played(2024, 1, [9, 9]),
    ];
    const a = (season: number, number: number) =>
      formsBefore({ season, number }, games).get('a')?.ancient;
    expect(a(2026, 2)).toMatchObject(form(2, 7));
    expect(a(2027, 1)).toMatchObject(form(2, 1));
    expect(a(2028, 1)).toBeUndefined();
  });

  it('the squads are compared by goals, conceded, plus-minus and balance', () => {
    const [none, second] = forecastsOf([
      played(2025, 1, [6, 0]),
      played(2025, 2, [0, 6]),
    ]);
    // Nobody has played yet: there is nothing to compare
    expect(none!.ancient.squads).toBeUndefined();
    expect(second!.ancient.squads).toEqual({
      goals: [3.5, 2.5],
      // a has conceded 0, b 6, the mean is 3
      conceded: [2.5, 3.5],
      plusMinus: [1, -1],
      balance: [0.17, -0.17],
    });
  });

  it('a player who changed teams has no conceded goals of his own', () => {
    const transfer = [row('t', 'A', 0, true), row('t', 'B', 0, true)];
    const [, second] = forecastsOf([
      played(2025, 1, [6, 0], transfer),
      played(2025, 2, [0, 0], transfer),
    ]);
    // He is the mean of the league (3) for half a game in each team
    expect(second!.ancient.squads!.conceded).toEqual([2.67, 3.33]);
  });

  it('remembers what the forecast gave the winner; a draw has no winner', () => {
    const [first, second, third] = forecastsOf([
      played(2025, 1, [60, 0]),
      played(2025, 2, [0, 1]),
      played(2025, 3, [1, 1]),
    ]);
    expect(first!.winnerExpected).toBe(50);
    expect(second!.winnerExpected).toBe(second!.ancient.expected[1]);
    expect(second!.winnerExpected).toBeLessThan(37);
    expect(third!.winnerExpected).toBeUndefined();
  });

  it('an unexpected win: the other team was 25 points of percent ahead or more', () => {
    expect(UPSET_GAP).toBe(25);
    expect([37, 38, 50, 90].map(isUpset)).toEqual([true, false, false, false]);
    expect(isUpset(undefined)).toBe(false);
  });
});
