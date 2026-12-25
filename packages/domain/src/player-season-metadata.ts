import {
  outcomeOf,
  systemOutcomesOf,
  type RatingSystemKey,
} from './outcomes.js';
import {
  IGameMetadata,
  IPlayerCommonTotalsMetadata,
  IPlayerMetadata,
  IPlayerGameRatings,
  IPlayerMetadataByGame,
} from './metadata.js';
import { RATING_SYSTEM_DEFAULT } from './metadata.js';
import { getMaxRepeatedCountHelper } from './player-common-metadata.js';
import { POSITIONAL_DRAW_POINTS, ROLE_BONUS } from './halves.js';

/**
 * The bonus of the positional system for a whole game (before S26/27, GLOSSARY: Новая
 * система счёта): the scale of the role by the result, +0.5 for a draw whatever the role.
 * A dual player has no result and gets nothing; a row without a role gets no win or loss.
 */
export function getPointsByPosition({
  hasPosition,
  hasDraw,
  hasWon,
  hasLose,
}: Pick<
  IPlayerMetadataByGame,
  'hasPosition' | 'hasDraw' | 'hasWon' | 'hasLose'
>): number {
  if (hasDraw) return POSITIONAL_DRAW_POINTS;
  if (!hasPosition || (!hasWon && !hasLose)) return 0;
  return (hasWon ? 1 : -1) * (ROLE_BONUS[hasPosition] ?? 0);
}

/** What a season needs to know about a game: its id and the metadata of the game. */
export interface SeasonGameInput {
  id: string | { toString(): string };
  metadata: Pick<
    IGameMetadata,
    | 'scoreFirstDraft'
    | 'scoreSecondDraft'
    | 'captainFirstDraft'
    | 'captainSecondDraft'
  >;
}

type GameInput = IPlayerMetadataByGame &
  IPlayerCommonTotalsMetadata &
  IPlayerGameRatings;

/** What one game adds to the additive fields of a season (ADR 0017, group a). */
export function contributionOf(input: GameInput, game: SeasonGameInput) {
  const gameMetadata = game.metadata;
  // A transfer player (both drafts) is counted by halves, unknown in the old metadata: 0
  const isTransfer = input.asFirstDraft && input.asSecondDraft;
  const plusMinus = isTransfer
    ? 0
    : input.asFirstDraft
      ? gameMetadata.scoreFirstDraft - gameMetadata.scoreSecondDraft
      : gameMetadata.scoreSecondDraft - gameMetadata.scoreFirstDraft;

  // A draw and a transfer player (no result) give 0
  const lastResult = input.hasWon ? 1 : input.hasLose ? -1 : 0;

  // Old rating system: an assist 1, a foot goal 1, a penalty 1, a head goal 2; it knows
  // no own goals (owner 2026-12-22)
  const ancientTotalPoints =
    input.totalAssists +
    input.totalGoalsByFoot +
    input.totalGoalsByPenalty +
    input.totalGoalsByHead * 2 +
    // An assist before a goal by head is worth 2: one more point (S10.27)
    (input.totalAssistsForHead ?? 0);

  // A game calculated with the systems apart (S10.110) brings its own numbers
  const ancient = input.ancient ?? {
    totalPoints: ancientTotalPoints,
    plusMinus,
    lastResult,
  };
  // No positional system before S26/27 (S10.127): the game adds nothing to it, not even a block
  const positional =
    input.positional === null
      ? null
      : (input.positional ?? {
          totalPoints: ancientTotalPoints + getPointsByPosition(input),
          plusMinus,
          lastResult,
        });

  return {
    totalAssists: input.totalAssists,
    totalGoalsByFoot: input.totalGoalsByFoot,
    totalGoalsByHead: input.totalGoalsByHead,
    totalGoalsByPenalty: input.totalGoalsByPenalty,
    totalGoalsByOwn: input.totalGoalsByOwn,
    totalGoals: input.totalGoals,

    totalGames: 1,
    totalWonGames: +input.hasWon,
    totalDraws: +input.hasDraw,
    totalLostGames: +input.hasLose,

    totalMvp: +input.isMvp,
    totalMvpByGoals: +input.isMvpByGoals,
    totalMvpByAssists: +input.isMvpByAssists,
    totalMvpGold: +(input.mvpPlace === 1),
    totalMvpSilver: +(input.mvpPlace === 2),
    totalMvpBronze: +(input.mvpPlace === 3),
    totalFirstGoals: input.totalFirstGoals ?? 0,
    totalWinningGoals: input.totalWinningGoals ?? 0,

    totalPlayedAsDual: +input.asDual,
    totalPlayedAsCaptain: +input.asCaptain,
    totalPlayedAsFirstDraft: +input.asFirstDraft,
    totalPlayedAsSecondDraft: +input.asSecondDraft,

    ancient,
    positional,
  };
}

function shiftGame(
  original: IPlayerMetadata,
  input: GameInput,
  game: SeasonGameInput,
  sign: 1 | -1,
): IPlayerMetadata {
  const c = contributionOf(input, game);
  // The default metadata has `totalPoints`, a season with games never had it:
  // keep the shape of the stored seasons (the golden master compares it)
  const rest: IPlayerMetadata & { totalPoints?: number } = { ...original };
  delete rest.totalPoints;
  const add = (value: number, delta: number) => value + sign * delta;
  const positional = c.positional;
  const base = original.positionalRatingSystem;
  // The block exists only with a game of the positional system (S10.133)
  const positionalRatingSystem = positional
    ? {
        positionalRatingSystem: {
          ...RATING_SYSTEM_DEFAULT,
          ...base,
          plusMinus: add(base?.plusMinus ?? 0, positional.plusMinus),
          lastResult: add(base?.lastResult ?? 0, positional.lastResult),
          totalPoints: add(base?.totalPoints ?? 0, positional.totalPoints),
        },
      }
    : {};

  return {
    ...rest,
    ...positionalRatingSystem,

    totalAssists: add(original.totalAssists, c.totalAssists),
    totalGoalsByFoot: add(original.totalGoalsByFoot, c.totalGoalsByFoot),
    totalGoalsByHead: add(original.totalGoalsByHead, c.totalGoalsByHead),
    totalGoalsByPenalty: add(
      original.totalGoalsByPenalty,
      c.totalGoalsByPenalty,
    ),
    totalGoalsByOwn: add(original.totalGoalsByOwn, c.totalGoalsByOwn),
    totalGoals: add(original.totalGoals, c.totalGoals),

    totalGames: add(original.totalGames, c.totalGames),
    totalWonGames: add(original.totalWonGames, c.totalWonGames),
    totalDraws: add(original.totalDraws, c.totalDraws),
    totalLostGames: add(original.totalLostGames, c.totalLostGames),

    totalMvp: add(original.totalMvp, c.totalMvp),
    totalMvpByGoals: add(original.totalMvpByGoals, c.totalMvpByGoals),
    totalMvpByAssists: add(original.totalMvpByAssists, c.totalMvpByAssists),
    // A season stored before the medals has no counters of them (S10.101)
    totalMvpGold: add(original.totalMvpGold ?? 0, c.totalMvpGold),
    totalMvpSilver: add(original.totalMvpSilver ?? 0, c.totalMvpSilver),
    totalMvpBronze: add(original.totalMvpBronze ?? 0, c.totalMvpBronze),
    totalFirstGoals: add(original.totalFirstGoals ?? 0, c.totalFirstGoals),
    totalWinningGoals: add(
      original.totalWinningGoals ?? 0,
      c.totalWinningGoals,
    ),

    totalPlayedAsDual: add(original.totalPlayedAsDual, c.totalPlayedAsDual),
    totalPlayedAsCaptain: add(
      original.totalPlayedAsCaptain,
      c.totalPlayedAsCaptain,
    ),
    totalPlayedAsFirstDraft: add(
      original.totalPlayedAsFirstDraft,
      c.totalPlayedAsFirstDraft,
    ),
    totalPlayedAsSecondDraft: add(
      original.totalPlayedAsSecondDraft,
      c.totalPlayedAsSecondDraft,
    ),

    // The outcomes of each system (S10.116) depend on the order: `rebuildGameSequence`
    ancientRatingSystem: {
      ...original.ancientRatingSystem,
      plusMinus: add(
        original.ancientRatingSystem.plusMinus,
        c.ancient.plusMinus,
      ),
      lastResult: add(
        original.ancientRatingSystem.lastResult,
        c.ancient.lastResult,
      ),
      totalPoints: add(
        original.ancientRatingSystem.totalPoints,
        c.ancient.totalPoints,
      ),
    },
  };
}

/**
 * Adds the contribution of one game to the additive fields of a season
 * (ADR 0017, group a: counters and rating sums). The lists and streaks are
 * not touched: they depend on the order of the games, see `rebuildGameSequence`.
 */
export function applyGame(
  original: IPlayerMetadata,
  input: GameInput,
  game: SeasonGameInput,
): IPlayerMetadata {
  return shiftGame(original, input, game, 1);
}

/** Subtracts what `applyGame` added for the same game. */
export function revertGame(
  original: IPlayerMetadata,
  input: GameInput,
  game: SeasonGameInput,
): IPlayerMetadata {
  return shiftGame(original, input, game, -1);
}

/** A game of the player, as the lists and streaks of a season need it. */
export interface SeasonSequenceGameInput {
  id: string | { toString(): string };
  metadata: Pick<IGameMetadata, 'captainFirstDraft' | 'captainSecondDraft'>;
  player: Pick<
    IPlayerMetadataByGame,
    'hasWon' | 'hasLose' | 'asCaptain' | 'asFirstDraft'
  > &
    Partial<Pick<IPlayerMetadataByGame, 'hasDraw' | 'injuredInHalf'>> &
    IPlayerGameRatings;
}

/**
 * Rebuilds the order-dependent fields of a season (ADR 0017, group c): the
 * lists of games and results, the captains and the streaks. `games` are all
 * published games of the player in the season, ordered by game number.
 */
export function rebuildGameSequence(
  original: IPlayerMetadata,
  games: SeasonSequenceGameInput[],
): IPlayerMetadata {
  const gamesResults: (1 | 0 | -1)[] = games.map(({ player }) =>
    player.hasWon ? 1 : player.hasLose ? -1 : 0,
  );

  // A game without the positional system (S10.127) has no positional outcome
  const outcomes = (system: RatingSystemKey) => {
    const counted = games.filter(({ player }) => player[system] !== null);
    return systemOutcomesOf(
      counted.map(({ player }) =>
        outcomeOf({ hasDraw: false, ...player }, system),
      ),
      // An injury is a mark of the positional system only
      system === 'positional'
        ? counted.flatMap(({ player }, i) => (player.injuredInHalf ? [i] : []))
        : [],
    );
  };

  // A season keeps the positional block only while it has a game of that system (S10.133);
  // its marks of injuries come from the games again, never from before
  const { positionalRatingSystem: stored, ...rest } = original;
  const { gamesInjured: _stale, ...positionalRatingSystem } = stored ?? {};
  const hasPositional = games.some(({ player }) => player.positional !== null);

  return {
    ...rest,

    // A season without games stays the default
    ...(games.length
      ? {
          ancientRatingSystem: {
            ...original.ancientRatingSystem,
            ...outcomes('ancient'),
          },
        }
      : {}),
    ...(hasPositional
      ? {
          positionalRatingSystem: {
            ...RATING_SYSTEM_DEFAULT,
            ...positionalRatingSystem,
            ...outcomes('positional'),
          },
        }
      : {}),

    gamesResults,
    gamesIds: games.map(({ id }) => id.toString()),

    gamesMaxWinStreak: getMaxRepeatedCountHelper(gamesResults, 1),
    gamesMaxDraftStreak: getMaxRepeatedCountHelper(gamesResults, 0),
    gamesMaxLostStreak: getMaxRepeatedCountHelper(gamesResults, -1),

    captainedGamesIds: games
      .filter(({ player }) => player.asCaptain)
      .map(({ id }) => id.toString()),
    captainedByPlayersIds: games
      .filter(({ player }) => !player.asCaptain)
      .map(({ player, metadata }) =>
        player.asFirstDraft
          ? metadata.captainFirstDraft
          : metadata.captainSecondDraft,
      ),
  };
}

export function accumulatePlayerSeasonMetadata(
  original: IPlayerMetadata,
  input: GameInput,
  game: SeasonGameInput,
): IPlayerMetadata {
  const added = applyGame(original, input, game);
  const lr = input.hasWon ? 1 : input.hasLose ? -1 : 0;
  const gamesResults: (1 | 0 | -1)[] = [...original.gamesResults, lr];
  const gameId = game.id.toString();

  // A game without the positional system (S10.127) has no positional outcome
  const outcomes = (system: RatingSystemKey) => {
    const before = original[`${system}RatingSystem`];
    const counted = input[system] !== null;
    const games = before?.gamesOutcomes ?? [];
    // An injury is a mark of the positional system only: ANCIENT knows none
    const injured =
      system === 'positional' && counted && input.injuredInHalf
        ? [...(before?.gamesInjured ?? []), games.length]
        : (before?.gamesInjured ?? []);
    return systemOutcomesOf(
      [...games, ...(counted ? [outcomeOf(input, system)] : [])],
      injured,
    );
  };

  return {
    ...added,

    ancientRatingSystem: {
      ...added.ancientRatingSystem,
      ...outcomes('ancient'),
    },
    ...(added.positionalRatingSystem
      ? {
          positionalRatingSystem: {
            ...added.positionalRatingSystem,
            ...outcomes('positional'),
          },
        }
      : {}),

    gamesResults,
    gamesIds: original.gamesIds.concat([gameId]),

    gamesMaxWinStreak: getMaxRepeatedCountHelper(gamesResults, 1),
    gamesMaxDraftStreak: getMaxRepeatedCountHelper(gamesResults, 0),
    gamesMaxLostStreak: getMaxRepeatedCountHelper(gamesResults, -1),

    captainedGamesIds: input.asCaptain
      ? original.captainedGamesIds.concat([gameId])
      : original.captainedGamesIds,
    captainedByPlayersIds: input.asCaptain
      ? original.captainedByPlayersIds
      : original.captainedByPlayersIds.concat([
          input.asFirstDraft
            ? game.metadata.captainFirstDraft
            : game.metadata.captainSecondDraft,
        ]),
  };
}
