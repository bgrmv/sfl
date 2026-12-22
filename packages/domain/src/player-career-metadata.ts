import { IPlayerMetadata } from './metadata.js';
import { systemOutcomesOf } from './outcomes.js';

/** The outcomes of a career: the games of the seasons one after another (S10.116). */
function careerOutcomes(
  original: IPlayerMetadata['ancientRatingSystem'],
  input: IPlayerMetadata['ancientRatingSystem'],
) {
  // A season stored before S10.116 has no outcomes of its own
  if (!original.gamesOutcomes && !input.gamesOutcomes) return {};
  const before = original.gamesOutcomes ?? [];
  // The marks of the later season move by the games before it
  return systemOutcomesOf(
    [...before, ...(input.gamesOutcomes ?? [])],
    [
      ...(original.gamesInjured ?? []),
      ...(input.gamesInjured ?? []).map(i => i + before.length),
    ],
  );
}
import { getMaxRepeatedCountHelper, sum } from './player-common-metadata.js';

export function calculateCareerAncientRatingSystem(
  original: IPlayerMetadata['ancientRatingSystem'],
  input: IPlayerMetadata['ancientRatingSystem'],
): IPlayerMetadata['ancientRatingSystem'] {
  return {
    ...careerOutcomes(original, input),
    plusMinus: sum(original.plusMinus, input.plusMinus),
    lastResult: sum(original.lastResult, input.lastResult),
    totalPoints: sum(original.totalPoints, input.totalPoints),
  };
}

export function calculateCareerPositionalRatingSystem(
  original: NonNullable<IPlayerMetadata['positionalRatingSystem']>,
  input: NonNullable<IPlayerMetadata['positionalRatingSystem']>,
): NonNullable<IPlayerMetadata['positionalRatingSystem']> {
  return {
    ...careerOutcomes(original, input),
    plusMinus: sum(original.plusMinus, input.plusMinus),
    lastResult: sum(original.lastResult, input.lastResult),
    totalPoints: sum(original.totalPoints, input.totalPoints),
  };
}

export function accumulatePlayerCareerMetadata(
  original: IPlayerMetadata,
  input: IPlayerMetadata,
): IPlayerMetadata {
  const gamesResults = original.gamesResults.concat(input.gamesResults) as (
    1 | 0 | -1
  )[];
  // Only the seasons with the positional system make it up: none, no block (S10.133)
  const [mine, theirs] = [
    original.positionalRatingSystem,
    input.positionalRatingSystem,
  ];
  const positional =
    mine && theirs
      ? calculateCareerPositionalRatingSystem(mine, theirs)
      : (mine ?? theirs);

  return {
    totalAssists: sum(original.totalAssists, input.totalAssists),
    totalGoalsByFoot: sum(original.totalGoalsByFoot, input.totalGoalsByFoot),
    totalGoalsByHead: sum(original.totalGoalsByHead, input.totalGoalsByHead),
    totalGoalsByPenalty: sum(
      original.totalGoalsByPenalty,
      input.totalGoalsByPenalty,
    ),
    totalGoalsByOwn: sum(original.totalGoalsByOwn, input.totalGoalsByOwn),
    totalGoals: sum(original.totalGoals, input.totalGoals),

    totalGames: sum(original.totalGames, input.totalGames),
    totalWonGames: sum(original.totalWonGames, input.totalWonGames),
    totalDraws: sum(original.totalDraws, input.totalDraws),
    totalLostGames: sum(original.totalLostGames, input.totalLostGames),

    totalMvp: sum(original.totalMvp, input.totalMvp),
    totalMvpByGoals: sum(original.totalMvpByGoals, input.totalMvpByGoals),
    totalMvpByAssists: sum(original.totalMvpByAssists, input.totalMvpByAssists),
    // Records stored before the medals have no counters of them (S10.101)
    totalMvpGold: sum(original.totalMvpGold ?? 0, input.totalMvpGold ?? 0),
    totalMvpSilver: sum(
      original.totalMvpSilver ?? 0,
      input.totalMvpSilver ?? 0,
    ),
    totalMvpBronze: sum(
      original.totalMvpBronze ?? 0,
      input.totalMvpBronze ?? 0,
    ),
    totalFirstGoals: sum(
      original.totalFirstGoals ?? 0,
      input.totalFirstGoals ?? 0,
    ),
    totalWinningGoals: sum(
      original.totalWinningGoals ?? 0,
      input.totalWinningGoals ?? 0,
    ),

    totalPlayedAsDual: sum(original.totalPlayedAsDual, input.totalPlayedAsDual),
    totalPlayedAsCaptain: sum(
      original.totalPlayedAsCaptain,
      input.totalPlayedAsCaptain,
    ),
    totalPlayedAsFirstDraft: sum(
      original.totalPlayedAsFirstDraft,
      input.totalPlayedAsFirstDraft,
    ),
    totalPlayedAsSecondDraft: sum(
      original.totalPlayedAsSecondDraft,
      input.totalPlayedAsSecondDraft,
    ),

    gamesResults,
    gamesIds: original.gamesIds.concat(input.gamesIds) as string[],
    captainedGamesIds: original.captainedGamesIds.concat(
      input.captainedGamesIds,
    ) as string[],
    captainedByPlayersIds: original.captainedByPlayersIds.concat(
      input.captainedByPlayersIds,
    ) as string[],

    gamesMaxWinStreak: getMaxRepeatedCountHelper(gamesResults, 1),
    gamesMaxDraftStreak: getMaxRepeatedCountHelper(gamesResults, 0),
    gamesMaxLostStreak: getMaxRepeatedCountHelper(gamesResults, -1),

    ancientRatingSystem: calculateCareerAncientRatingSystem(
      original.ancientRatingSystem,
      input.ancientRatingSystem,
    ),
    ...(positional ? { positionalRatingSystem: { ...positional } } : {}),
  };
}
