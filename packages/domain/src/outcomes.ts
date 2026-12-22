// The outcome of a game for a player and the outcomes of a season, in each rating system
// (GLOSSARY «Исход», «Исходы сезона», «Форма», «Серия»; docs/specs/halves.md, S10.116).
import type {
  GameOutcome,
  IPlayerGameRatings,
  IPlayerMetadataByGame,
  ISystemOutcomes,
} from './metadata.js';

export type RatingSystemKey = 'ancient' | 'positional';

/**
 * The outcome of one game in a system. A game calculated before S10.116 has no outcome of
 * its own: the flags of the game give it, the same in both systems, as they were counted.
 */
export function outcomeOf(
  player: Pick<IPlayerMetadataByGame, 'hasWon' | 'hasDraw' | 'hasLose'> &
    IPlayerGameRatings,
  system: RatingSystemKey,
): GameOutcome {
  const own = player[system]?.outcome;
  if (own) return own;
  return player.hasWon ? 'W' : player.hasLose ? 'L' : player.hasDraw ? 'D' : '?';
}

/** The longest run of one outcome; any other outcome breaks it. */
function longestRun(outcomes: readonly GameOutcome[], of: GameOutcome) {
  let best = 0;
  let run = 0;
  for (const outcome of outcomes) {
    run = outcome === of ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** The outcomes of a season from the outcome of each of its games, in the order played. */
export function systemOutcomesOf(
  outcomes: readonly GameOutcome[],
  injured: readonly number[] = [],
): ISystemOutcomes {
  const count = (of: GameOutcome) => outcomes.filter(o => o === of).length;
  return {
    totalWonGames: count('W'),
    totalDraws: count('D'),
    totalLostGames: count('L'),
    totalInjuries: count('I'),
    gamesOutcomes: [...outcomes],
    ...(injured.length ? { gamesInjured: [...injured] } : {}),
    gamesMaxWinStreak: longestRun(outcomes, 'W'),
    gamesMaxDraftStreak: longestRun(outcomes, 'D'),
    gamesMaxLostStreak: longestRun(outcomes, 'L'),
  };
}
