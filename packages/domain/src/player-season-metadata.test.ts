// What a Game adds to a player's Season (GLOSSARY: Old / New rating system,
// Plus-minus, Last result); a test is named after the rule.
import {
  EnumPlayerPosition,
  METADATA_BY_GAME_DEFAULT,
  METADATA_COMMON_TOTALS_GAME_DEFAULT,
  METADATA_DEFAULT,
} from './metadata.js';
import {
  accumulatePlayerSeasonMetadata,
  applyGame,
  getPointsByPosition,
  rebuildGameSequence,
  revertGame,
} from './player-season-metadata.js';

const { Goalkeeper, Defender, Midfielder, Forward } = EnumPlayerPosition;

/** What one game gave to the player (as the game metadata flow computes it). */
const played = (overrides: Record<string, unknown> = {}) =>
  ({
    ...METADATA_BY_GAME_DEFAULT,
    ...METADATA_COMMON_TOTALS_GAME_DEFAULT,
    asFirstDraft: true,
    ...overrides,
  }) as any;

const won = { hasWon: true };
const lost = { hasLose: true };
const draw = { hasDraw: true };

const gameOf = (scoreFirst = 0, scoreSecond = 0, id = 'game-1') =>
  ({
    id,
    metadata: {
      scoreFirstDraft: scoreFirst,
      scoreSecondDraft: scoreSecond,
      captainFirstDraft: 'captain-white',
      captainSecondDraft: 'captain-red',
    },
  }) as any;

const add = (
  input: Record<string, unknown>,
  game = gameOf(),
  original = METADATA_DEFAULT,
) => accumulatePlayerSeasonMetadata(original, played(input), game);

describe('getPointsByPosition: bonus of the New rating system', () => {
  it.each([
    [Goalkeeper, 4],
    [Defender, 3],
    [Midfielder, 2],
    [Forward, 1],
  ])('a %s gets +%i for a win and -%i for a loss', (hasPosition, weight) => {
    expect(getPointsByPosition(played({ hasPosition, ...won }))).toBe(weight);
    expect(getPointsByPosition(played({ hasPosition, ...lost }))).toBe(-weight);
  });

  // M-02 fixed (S10.107): the draw of the positional system is +0.5, whatever the role
  it('a draw gives +0.5', () => {
    expect(
      getPointsByPosition(played({ hasPosition: Goalkeeper, ...draw })),
    ).toBe(0.5);
  });

  it('a player without a position gets no bonus', () => {
    expect(getPointsByPosition(played({ ...won }))).toBe(0);
  });
});

describe('Season: results of a player', () => {
  it('a win, a draw and a loss are counted separately', () => {
    expect(add(won)).toMatchObject({
      totalGames: 1,
      totalWonGames: 1,
      totalDraws: 0,
      totalLostGames: 0,
    });
    expect(add(draw)).toMatchObject({ totalWonGames: 0, totalDraws: 1 });
    expect(add(lost)).toMatchObject({ totalLostGames: 1, totalDraws: 0 });
  });

  it('the games and their results are listed in order', () => {
    const afterWin = add(won, gameOf(1, 0, 'g1'));
    const afterLoss = add(lost, gameOf(0, 1, 'g2'), afterWin);

    expect(afterLoss.gamesIds).toEqual(['g1', 'g2']);
    expect(afterLoss.gamesResults).toEqual([1, -1]);
  });

  it('streaks: the longest run of wins, draws and losses', () => {
    const results = [won, won, draw, lost, lost, lost, won];
    const season = results.reduce(
      (acc, result, i) => add(result, gameOf(0, 0, `g${i}`), acc),
      METADATA_DEFAULT,
    );

    expect(season).toMatchObject({
      gamesMaxWinStreak: 2,
      gamesMaxDraftStreak: 1,
      gamesMaxLostStreak: 3,
    });
  });

  it('a dual player gets no result and the game counts as a dual player game', () => {
    const season = add({ asDual: true, asSecondDraft: true });

    expect(season).toMatchObject({
      totalGames: 1,
      totalWonGames: 0,
      totalLostGames: 0,
      totalDraws: 0,
      totalPlayedAsDual: 1,
    });
  });

  it('a dual player has a Last result of 0', () => {
    const season = add({ asDual: true, asSecondDraft: true });

    expect(season.ancientRatingSystem.lastResult).toBe(0);
    expect(season.gamesResults).toEqual([0]);
  });
});

describe('Season: Old rating system', () => {
  it('points: an assist 1, a foot goal 1, a penalty 1, a head goal 2', () => {
    const season = add({
      totalAssists: 1,
      totalGoalsByFoot: 1,
      totalGoalsByPenalty: 1,
      totalGoalsByHead: 1,
    });

    expect(season.ancientRatingSystem.totalPoints).toBe(5);
  });

  it('knows no own goals: they take nothing from its points (owner 2026-12-22)', () => {
    const season = add({ totalAssists: 2, totalGoalsByOwn: 1 });
    expect(season.ancientRatingSystem.totalPoints).toBe(2);
  });

  it('plus-minus is the goal difference of the team of the player', () => {
    expect(add(won, gameOf(5, 2)).ancientRatingSystem.plusMinus).toBe(3);
    expect(
      add({ ...lost, asFirstDraft: false, asSecondDraft: true }, gameOf(5, 2))
        .ancientRatingSystem.plusMinus,
    ).toBe(-3);
  });

  it('last result: +1 for a win, 0 for a draw, -1 for a loss', () => {
    expect(add(won).ancientRatingSystem.lastResult).toBe(1);
    expect(add(draw).ancientRatingSystem.lastResult).toBe(0);
    expect(add(lost).ancientRatingSystem.lastResult).toBe(-1);
  });

  it('the points of the games add up over the season', () => {
    const first = add({ totalAssists: 2 }, gameOf(0, 0, 'g1'));
    const second = add({ totalGoalsByFoot: 1 }, gameOf(0, 0, 'g2'), first);

    expect(second.ancientRatingSystem.totalPoints).toBe(3);
  });
});

describe('Season: New rating system', () => {
  it('points: the same points as the Old system plus the bonus of the position', () => {
    const season = add({
      ...won,
      hasPosition: Defender,
      totalAssists: 1,
      totalGoalsByFoot: 1,
    });

    expect(season.positionalRatingSystem.totalPoints).toBe(2 + 3);
  });

  it('a loss of a goalkeeper costs 4', () => {
    const season = add({ ...lost, hasPosition: Goalkeeper });

    expect(season.positionalRatingSystem.totalPoints).toBe(-4);
  });

  it('is counted from its own totals, not from the Old system', () => {
    // game 1: a goalkeeper wins with 5 assists: Old 5, New 5 + 4
    const first = add(
      { ...won, hasPosition: Goalkeeper, totalAssists: 5 },
      gameOf(1, 0, 'g1'),
    );
    const second = add({ totalAssists: 1 }, gameOf(0, 0, 'g2'), first);

    expect(second.ancientRatingSystem.totalPoints).toBe(6);
    expect(second.positionalRatingSystem.totalPoints).toBe(10);
  });

  it('plus-minus and Last result are its own too', () => {
    const first = add(won, gameOf(2, 0, 'g1'));
    const other = {
      ...first,
      ancientRatingSystem: {
        ...first.ancientRatingSystem,
        plusMinus: 100,
        lastResult: 100,
      },
    };
    const second = add(won, gameOf(1, 0, 'g2'), other);

    expect(second.positionalRatingSystem.plusMinus).toBe(3);
    expect(second.positionalRatingSystem.lastResult).toBe(2);
  });

  it('a head goal weighs 2', () => {
    const season = add({ totalGoalsByHead: 1 });

    expect(season.positionalRatingSystem.totalPoints).toBe(2);
  });

  it('a dual player gets no bonus or penalty of the position', () => {
    const season = add({
      asDual: true,
      asSecondDraft: true,
      hasPosition: Goalkeeper,
    });

    expect(season.positionalRatingSystem.totalPoints).toBe(0);
  });
});

describe('Season: captains', () => {
  it('the games as a captain are counted and the captain is not "captained by" anybody', () => {
    const season = add({ asCaptain: true });

    expect(season.totalPlayedAsCaptain).toBe(1);
    expect(season.captainedByPlayersIds).toEqual([]);
  });

  it('a player is "captained by" the captain of the draft they played for', () => {
    const first = add({ asFirstDraft: true }, gameOf(0, 0, 'g1'));
    const second = add(
      { asFirstDraft: false, asSecondDraft: true },
      gameOf(0, 0, 'g2'),
      first,
    );

    expect(second.captainedByPlayersIds).toEqual([
      'captain-white',
      'captain-red',
    ]);
  });

  it('the games per draft are counted', () => {
    const season = add({ asFirstDraft: true });

    expect(season).toMatchObject({
      totalPlayedAsFirstDraft: 1,
      totalPlayedAsSecondDraft: 0,
    });
  });

  it('the list of captained games holds only the games as a captain', () => {
    const first = add({}, gameOf(0, 0, 'g1'));
    const second = add({ asCaptain: true }, gameOf(0, 0, 'g2'), first);

    expect(second.captainedGamesIds).toEqual(['g2']);
  });
});

describe('Season: MVP and goals totals', () => {
  it('the three kinds of MVP are counted separately', () => {
    const season = add({ isMvp: true, isMvpByGoals: true });

    expect(season).toMatchObject({
      totalMvp: 1,
      totalMvpByGoals: 1,
      totalMvpByAssists: 0,
    });
  });

  it('goals and assists add up over the games', () => {
    const season = add({
      totalGoalsByFoot: 2,
      totalGoalsByHead: 1,
      totalGoalsByPenalty: 1,
      totalGoals: 4,
      totalAssists: 3,
    });

    expect(season).toMatchObject({
      totalGoalsByFoot: 2,
      totalGoalsByHead: 1,
      totalGoalsByPenalty: 1,
      totalGoals: 4,
      totalAssists: 3,
    });
  });
});

describe('Season: the positional system from S26/27 only (S10.127)', () => {
  it('a game without the positional system adds nothing to it, not even an outcome', () => {
    const season = add({
      ...won,
      hasPosition: Goalkeeper,
      ancient: { totalPoints: 1, plusMinus: 1, lastResult: 1, outcome: 'W' },
      positional: null,
    });
    expect(season.ancientRatingSystem.totalPoints).toBe(1);
    expect(season.ancientRatingSystem.gamesOutcomes).toEqual(['W']);
  });
});

describe('Season: no positional numbers are kept before S26/27 (S10.133)', () => {
  const before = {
    ...won,
    ancient: { totalPoints: 1, plusMinus: 1, lastResult: 1, outcome: 'W' },
    positional: null,
  };
  const after = {
    ...won,
    hasPosition: Goalkeeper,
    ancient: { totalPoints: 1, plusMinus: 1, lastResult: 1, outcome: 'W' },
    positional: { totalPoints: 5, plusMinus: 1, lastResult: 1, outcome: 'W' },
  };

  it('a season of games before S26/27 has no positional block at all', () => {
    const season = add(before, gameOf(1, 0, 'g2'), add(before));
    expect(season).not.toHaveProperty('positionalRatingSystem');
  });

  it('the block appears with the first game of the positional system', () => {
    const season = add(after, gameOf(1, 0, 'g2'), add(before));
    expect(season.positionalRatingSystem).toMatchObject({
      totalPoints: 5,
      plusMinus: 1,
      lastResult: 1,
      gamesOutcomes: ['W'],
    });
  });

  it('the incremental way keeps no block either, and drops it when its last game goes', () => {
    const game = gameOf(1, 0);
    const sequence = (input: Record<string, unknown>) => ({
      id: 'game-1',
      metadata: game.metadata,
      player: played(input),
    });
    const old = rebuildGameSequence(
      applyGame(METADATA_DEFAULT, played(before), game),
      [sequence(before)],
    );
    expect(old).not.toHaveProperty('positionalRatingSystem');

    const added = rebuildGameSequence(
      applyGame(METADATA_DEFAULT, played(after), game),
      [sequence(after)],
    );
    expect(added.positionalRatingSystem?.totalPoints).toBe(5);
    const reverted = rebuildGameSequence(
      revertGame(added, played(after), game),
      [],
    );
    expect(reverted).not.toHaveProperty('positionalRatingSystem');
  });
});
