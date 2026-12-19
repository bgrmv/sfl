// Rules of the league for one Game: score, result, captains, MVP and what a
// player gets out of it (GLOSSARY.md). Pure: plain objects in, metadata out.
import type { MvpPlace } from '@sfl/schemas';
import {
  EnumPlayerPosition,
  EnumPlayerPositionDetail,
  IGameMetadata,
  IPlayerCommonTotalsMetadata,
  IPlayerGameResultMetadata,
  IPlayerMetadataByGame,
  METADATA_BY_GAME_DEFAULT,
  METADATA_COMMON_TOTALS_GAME_DEFAULT,
} from './metadata.js';
import { goalMoments } from './goal-moments.js';
import { getPointsByPosition } from './player-season-metadata.js';

type IdLike = string | { toString(): string };

/** A row of the statistics of a game (the ids may be strings or database ids). */
export interface GamePlayerStatistic {
  playerId: IdLike;
  teamId: IdLike;
  goalsByFoot?: number;
  goalsByHead?: number;
  goalsByPenalty?: number;
  goalsByOwn?: number;
  assists?: number;
  isMVP?: boolean;
  /** The medal of an MVP from the season S26/27 (S10.101): 1 gold, 2 silver, 3 bronze. */
  mvpPlace?: MvpPlace | null;
  isDual?: boolean;
  isCaptain?: boolean;
  position?: EnumPlayerPosition | null;
  positionDetail?: EnumPlayerPositionDetail | null;
}

/**
 * One goal of the game in the order it was scored (S10.27). Only the assists matter
 * to the calculation: an assist before a goal by head is worth 2.
 */
export interface GameEvent {
  kind: 'goal' | 'head' | 'penalty' | 'own';
  teamId: IdLike;
  authorId: IdLike;
  assistIds: IdLike[];
}

export interface GameInput {
  teams: [{ id: IdLike }, { id: IdLike }] | { id: IdLike }[];
  statistics: GamePlayerStatistic[];
  /** Optional: the order of the goals; a game without it has assists of 1. */
  events?: GameEvent[];
}

/**
 * How many assists of the player were assists before a goal by head; with a team,
 * only the goals of that team (a dual player has a row in each).
 */
export function headAssistsOf(
  playerId: string,
  events: readonly GameEvent[] | undefined,
  teamId?: string,
) {
  return (events ?? [])
    .filter(
      event =>
        event.kind === 'head' &&
        (teamId === undefined || String(event.teamId) === teamId),
    )
    .flatMap(event => event.assistIds)
    .filter(id => String(id) === playerId).length;
}

type PointsStatistic = Pick<
  GamePlayerStatistic,
  'goalsByFoot' | 'goalsByHead' | 'goalsByPenalty' | 'goalsByOwn' | 'assists'
>;

/** Points of a player for a game (GLOSSARY: Очки игрока); headAssists from headAssistsOf. */
export function playerGamePoints(stat: PointsStatistic, headAssists: number) {
  return (
    (stat.goalsByFoot ?? 0) +
    (stat.goalsByHead ?? 0) * 2 +
    (stat.goalsByPenalty ?? 0) +
    (stat.assists ?? 0) +
    headAssists -
    (stat.goalsByOwn ?? 0)
  );
}

/** The bonus of the positional rating system for the result of the team; none for a dual player (null). */
export function positionBonus(
  position: EnumPlayerPosition | null | undefined,
  result: 'won' | 'lost' | 'draw' | null,
) {
  return getPointsByPosition({
    ...METADATA_BY_GAME_DEFAULT,
    hasPosition: position ?? null,
    hasWon: result === 'won',
    hasLose: result === 'lost',
    hasDraw: result === 'draw',
  });
}

/** Who scored the first and the winning goal; an own goal is nobody's (S10.97). */
function goalCredits(game: GameInput) {
  const events = game.events ?? [];
  const moments = goalMoments(
    events,
    game.teams.map(t => String(t.id)),
  );
  const scorer = (index: number | null) => {
    const event = index === null ? undefined : events[index];
    return event && event.kind !== 'own' ? String(event.authorId) : null;
  };
  return { first: scorer(moments.first), winning: scorer(moments.winning) };
}

export type GameMetadataErrorCode = 'UNKNOWN_TEAM' | 'CAPTAINS_COUNT';

/** The data of the game breaks a rule of the league; the caller maps it to its own error. */
export class GameMetadataError extends Error {
  constructor(
    readonly code: GameMetadataErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'GameMetadataError';
  }
}

interface AggregatedStatistic {
  playerId: string;
  teamId: string;
  assists: number;
  goalsByFoot: number;
  goalsByHead: number;
  goalsByOwn: number;
  goalsByPenalty: number;
  isMVP: boolean;
  isCaptain: boolean;
  isDual: boolean;
  position: EnumPlayerPosition | null;
  positionDetail: EnumPlayerPositionDetail | null;
}

export function calculateGameMetadata(game: GameInput): IGameMetadata {
  const teamFirstIdHelper = game.teams.at(0)!.id.toString();
  const teamSecondIdHelper = game.teams.at(1)!.id.toString();

  // Rules of the league: GLOSSARY.md (a head goal weighs 2, an own goal
  // goes to the opponent and costs its author a point)
  const sumOf = (
    pick: (stat: GamePlayerStatistic) => number | undefined,
  ): number =>
    game.statistics.reduce((curr, stat) => curr + (pick(stat) ?? 0), 0);
  const scoredGoals = (stat: GamePlayerStatistic): number =>
    (stat.goalsByFoot ?? 0) +
    (stat.goalsByHead ?? 0) * 2 +
    (stat.goalsByPenalty ?? 0);

  const totalPlayers: number = new Set(
    game.statistics.map(s => s.playerId.toString()),
  ).size;
  const totalGoalsByFoot: number = sumOf(s => s.goalsByFoot);
  const totalGoalsByHead: number = sumOf(s => s.goalsByHead);
  const totalGoalsByPenalty: number = sumOf(s => s.goalsByPenalty);
  const totalGoalsByOwn: number = sumOf(s => s.goalsByOwn);
  const totalAssists: number = sumOf(s => s.assists);

  // Score
  const score: [number, number] = [0, 0];
  for (const next of game.statistics) {
    const own = scoredGoals(next);
    const auto = next.goalsByOwn ?? 0;

    if (next.teamId.toString() === teamFirstIdHelper) {
      score[0] += own;
      score[1] += auto;
    } else if (next.teamId.toString() === teamSecondIdHelper) {
      score[0] += auto;
      score[1] += own;
    } else {
      throw new GameMetadataError(
        'UNKNOWN_TEAM',
        'Unexpected error occurred while calculating score metadata',
      );
    }
  }
  const scoreIsDraw: boolean = score[0] === score[1];
  const scoreFirstDraft: number = score[0];
  const scoreSecondDraft: number = score[1];

  // Goals of the game: everything on the scoreboard, own goals included
  const totalGoals: number = scoreFirstDraft + scoreSecondDraft;
  // Points of the players: goals and assists, minus own goals
  const totalPoints: number =
    sumOf(scoredGoals) +
    totalAssists +
    sumOf(s => headAssistsOf(String(s.playerId), game.events)) -
    totalGoalsByOwn;

  // Team
  const teamWon: string | null = scoreIsDraw
    ? null
    : score[0] > score[1]
      ? teamFirstIdHelper
      : teamSecondIdHelper;

  const teamLost: string | null = scoreIsDraw
    ? null
    : score[0] < score[1]
      ? teamFirstIdHelper
      : teamSecondIdHelper;

  const isTeamFromFirstDraftWon = scoreFirstDraft > scoreSecondDraft;
  const isTeamFromFirstDraftLost = scoreFirstDraft < scoreSecondDraft;
  const isTeamFromSecondDraftWon = scoreFirstDraft < scoreSecondDraft;
  const isTeamFromSecondDraftLost = scoreFirstDraft > scoreSecondDraft;

  // Captains: exactly one per draft
  const captainsOf = (teamId: string): string[] =>
    game.statistics
      .filter(stat => stat.isCaptain && stat.teamId.toString() === teamId)
      .map(stat => stat.playerId.toString());
  const captainsFirst = [...new Set(captainsOf(teamFirstIdHelper))];
  const captainsSecond = [...new Set(captainsOf(teamSecondIdHelper))];
  if (captainsFirst.length !== 1 || captainsSecond.length !== 1) {
    throw new GameMetadataError(
      'CAPTAINS_COUNT',
      'Each team needs exactly one captain',
    );
  }

  const captainFirstDraft: string = captainsFirst[0];
  const captainSecondDraft: string = captainsSecond[0];

  const captainWon: string | null = scoreIsDraw
    ? null
    : isTeamFromFirstDraftWon
      ? captainFirstDraft
      : captainSecondDraft;
  const captainLost: string | null = scoreIsDraw
    ? null
    : isTeamFromFirstDraftLost
      ? captainFirstDraft
      : captainSecondDraft;

  const isCaptainFirstDraftWon: boolean =
    !scoreIsDraw && captainWon === captainFirstDraft;
  const isCaptainFirstDraftDraw: boolean = scoreIsDraw;
  const isCaptainFirstDraftLost: boolean =
    !scoreIsDraw && captainLost === captainFirstDraft;

  const isCaptainSecondDraftWon: boolean =
    !scoreIsDraw && captainWon === captainSecondDraft;
  const isCaptainSecondDraftDraw: boolean = scoreIsDraw;
  const isCaptainSecondDraftLost: boolean =
    !scoreIsDraw && captainLost === captainSecondDraft;

  // Players
  const playerIdsOfFirstDraft = game.statistics
    .filter(stat => stat.teamId.toString() === teamFirstIdHelper)
    .map(stat => stat.playerId.toString());
  const playerIdsOfSecondDraft = game.statistics
    .filter(stat => stat.teamId.toString() === teamSecondIdHelper)
    .map(stat => stat.playerId.toString());

  // MVPs: a player who plays for both teams is one player, rows are summed.
  // The leaders of a tie all get it; with nothing scored there is no leader.
  const leadersBy = (
    pick: (stat: GamePlayerStatistic) => number | undefined,
  ): string[] => {
    const totals = new Map<string, number>();
    for (const stat of game.statistics) {
      const id = stat.playerId.toString();
      totals.set(id, (totals.get(id) ?? 0) + (pick(stat) ?? 0));
    }
    const max = Math.max(0, ...totals.values());

    return max === 0
      ? []
      : [...totals].filter(([, total]) => total === max).map(([id]) => id);
  };

  const mvpByAssistsIds: string[] = leadersBy(s => s.assists);
  const mvpByGoalsIds: string[] = leadersBy(scoredGoals);
  const mvpByGoalsHeadIds: string[] = leadersBy(s => s.goalsByHead);

  // An MVP is named by the organizer: the mark before S26/27, a medal after (S10.101)
  const mvpListIds: string[] = [
    ...new Set(
      game.statistics
        .filter(s => s.isMVP || s.mvpPlace)
        .map(s => s.playerId.toString()),
    ),
  ];
  const medalists = (place: MvpPlace) => [
    ...new Set(
      game.statistics
        .filter(s => s.mvpPlace === place)
        .map(s => s.playerId.toString()),
    ),
  ];
  const mvpGoldIds = medalists(1);
  const mvpSilverIds = medalists(2);
  const mvpBronzeIds = medalists(3);

  return {
    // Common
    totalAssists,
    totalPlayers,
    totalGoalsByFoot,
    totalGoalsByHead,
    totalGoalsByPenalty,
    totalGoalsByOwn,
    totalGoals,
    totalPoints,

    // Score
    score,
    scoreIsDraw,
    scoreFirstDraft,
    scoreSecondDraft,

    // Team
    teamWon,
    teamLost,
    isTeamFromFirstDraftWon,
    isTeamFromFirstDraftLost,
    isTeamFromSecondDraftWon,
    isTeamFromSecondDraftLost,

    // Captains
    captainFirstDraft,
    captainSecondDraft,
    captainWon,
    captainLost,
    isCaptainFirstDraftWon,
    isCaptainFirstDraftDraw,
    isCaptainFirstDraftLost,
    isCaptainSecondDraftWon,
    isCaptainSecondDraftDraw,
    isCaptainSecondDraftLost,

    playerIdsOfFirstDraft,
    playerIdsOfSecondDraft,

    // MVP
    mvpByGoalsIds,
    mvpByGoalsHeadIds,
    mvpByAssistsIds,
    mvpListIds,
    mvpGoldIds,
    mvpSilverIds,
    mvpBronzeIds,

    players: {},
  };
}

/** What one player got out of a game whose metadata is already calculated. */
export function calculatePlayerGameResultMetadata(
  playerId: string,
  game: GameInput & { metadata: IGameMetadata },
  now: () => Date = () => new Date(),
): IPlayerGameResultMetadata {
  let playerGameResultMetadata: IPlayerGameResultMetadata = {
    ...METADATA_BY_GAME_DEFAULT,
    ...METADATA_COMMON_TOTALS_GAME_DEFAULT,
    errors: [],
  };

  const dateError = now();
  const gameMetadata: IGameMetadata = game.metadata;
  const credits = goalCredits(game);

  const statistics = game.statistics.filter(
    s => s.playerId.toString() === playerId,
  );
  const isPlayerInBothTeams = statistics.length === 2;

  // A dual player plays for both teams: the rows of both teams are summed
  const statistic = statistics.reduce<AggregatedStatistic>(
    (acc, next) => ({
      playerId: next.playerId.toString(),
      teamId: next.teamId.toString(),

      assists: acc.assists + (next.assists ?? 0),
      goalsByFoot: acc.goalsByFoot + (next.goalsByFoot ?? 0),
      goalsByHead: acc.goalsByHead + (next.goalsByHead ?? 0),
      goalsByOwn: acc.goalsByOwn + (next.goalsByOwn ?? 0),
      goalsByPenalty: acc.goalsByPenalty + (next.goalsByPenalty ?? 0),

      isMVP: acc.isMVP || !!next.isMVP,
      isCaptain: acc.isCaptain || !!next.isCaptain,
      isDual: acc.isDual || !!next.isDual,
      position: acc.position || next.position || null,
      // The direction goes with the row that gave the role
      positionDetail: acc.position
        ? (acc.positionDetail ?? null)
        : next.position
          ? (next.positionDetail ?? null)
          : null,
    }),
    {
      playerId: '',
      teamId: '',

      assists: 0,
      goalsByFoot: 0,
      goalsByHead: 0,
      goalsByOwn: 0,
      goalsByPenalty: 0,

      isMVP: false,
      isCaptain: false,
      isDual: false,
      position: null,
      positionDetail: null,
    },
  );

  try {
    const asFirstDraft = isPlayerInBothTeams
      ? true
      : gameMetadata.playerIdsOfFirstDraft.includes(playerId);
    const asSecondDraft = isPlayerInBothTeams
      ? true
      : gameMetadata.playerIdsOfSecondDraft.includes(playerId);

    const playerMetadataByGame: IPlayerMetadataByGame = {
      ...METADATA_BY_GAME_DEFAULT,

      isMvp: gameMetadata.mvpListIds.includes(playerId),
      isMvpByAssists: gameMetadata.mvpByAssistsIds.includes(playerId),
      // A game saved before the medals has no lists of them
      mvpPlace: gameMetadata.mvpGoldIds?.includes(playerId)
        ? 1
        : gameMetadata.mvpSilverIds?.includes(playerId)
          ? 2
          : gameMetadata.mvpBronzeIds?.includes(playerId)
            ? 3
            : null,
      isMvpByGoals: gameMetadata.mvpByGoalsIds.includes(playerId),

      asCaptain: statistic.isCaptain,
      asFirstDraft,
      asSecondDraft,
      asDual: statistic.isDual,
      hasPosition: statistic.position,
      hasPositionDetail: statistic.positionDetail,
      // The result is the result of the draft; a dual player has none
      hasWon: isPlayerInBothTeams
        ? false
        : asFirstDraft
          ? gameMetadata.scoreFirstDraft > gameMetadata.scoreSecondDraft
          : gameMetadata.scoreSecondDraft > gameMetadata.scoreFirstDraft,
      hasLose: isPlayerInBothTeams
        ? false
        : asFirstDraft
          ? gameMetadata.scoreFirstDraft < gameMetadata.scoreSecondDraft
          : gameMetadata.scoreSecondDraft < gameMetadata.scoreFirstDraft,
      hasDraw: isPlayerInBothTeams ? false : gameMetadata.scoreIsDraw,
    };

    const totalAssists = statistic.assists;
    const totalGoalsByFoot = statistic.goalsByFoot;
    const totalGoalsByHead = statistic.goalsByHead;
    const totalGoalsByPenalty = statistic.goalsByPenalty;
    const totalGoalsByOwn = statistic.goalsByOwn;
    // A head goal weighs 2; an own goal is not a goal of its author
    const totalGoals =
      totalGoalsByFoot + totalGoalsByHead * 2 + totalGoalsByPenalty;
    // An assist before a goal by head is worth 2: the extra point (S10.27)
    const headAssists = headAssistsOf(playerId, game.events);
    const firstGoals = +(credits.first === playerId);
    const winningGoals = +(credits.winning === playerId);

    const playerCommonTotalsMetadata: IPlayerCommonTotalsMetadata = {
      totalAssists,
      totalGoalsByFoot,
      totalGoalsByHead,
      totalGoalsByPenalty,
      totalGoalsByOwn,
      totalGoals,
      totalPoints: playerGamePoints(statistic, headAssists),
      ...(headAssists ? { totalAssistsForHead: headAssists } : {}),
      ...(firstGoals ? { totalFirstGoals: firstGoals } : {}),
      ...(winningGoals ? { totalWinningGoals: winningGoals } : {}),
    };

    playerGameResultMetadata = {
      ...playerGameResultMetadata,
      ...playerMetadataByGame,
      ...playerCommonTotalsMetadata,
    };
  } catch (error) {
    playerGameResultMetadata = {
      ...METADATA_BY_GAME_DEFAULT,
      ...METADATA_COMMON_TOTALS_GAME_DEFAULT,
      errors: [
        ...playerGameResultMetadata.errors,
        {
          name: 'player game result metadata crashed',
          message: error instanceof Error ? error.message : String(error),
          date: dateError,
        },
      ],
    };
  }

  return playerGameResultMetadata;
}
