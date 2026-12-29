// Rules of the league for one Game: score, result, captains, MVP and what a
// player gets out of it (GLOSSARY.md). Pure: plain objects in, metadata out.
import {
  goalHelpers,
  halvesOf,
  hasPositionalSystem,
  isHalvesSeason,
  type GoalAttack,
  type HalfPosition,
  type InjuredInHalf,
  type MvpPlace,
} from '@sfl/schemas';
import {
  EnumPlayerPosition,
  EnumPlayerPositionDetail,
  IGameMetadata,
  IPlayerCommonTotalsMetadata,
  IPlayerGameResultMetadata,
  IPlayerMetadataByGame,
  type GameOutcome,
  METADATA_BY_GAME_DEFAULT,
  METADATA_COMMON_TOTALS_GAME_DEFAULT,
} from './metadata.js';
import { goalMoments } from './goal-moments.js';
import { goalWeight, isAfterHeader } from './goal-weight.js';
import { getPointsByPosition } from './player-season-metadata.js';
import { HALF_SHARE, halfBonus, type HalfOutcome } from './halves.js';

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
  /** The 1st and the 2nd half (S10.104, S10.107); an old row has none: both are its position. */
  halves?: readonly (HalfPosition | null)[] | null;
  /** The half of the injury (S10.104): 1, 2 or none. */
  injuredInHalf?: InjuredInHalf | null;
}

/**
 * One goal of the game in the order it was scored (S10.27). The totals of the players do not
 * know that a goal came after a header: what it adds is taken from here.
 */
export interface GameEvent {
  kind: 'goal' | 'head' | 'penalty' | 'own';
  teamId: IdLike;
  authorId: IdLike;
  assistIds: IdLike[];
  /** How the attack before a penalty or an own goal ended (S10.222); an old goal has none. */
  attack?: GoalAttack;
  /** Who touched it last before the own goal, or who was fouled before the penalty. */
  attackerId?: IdLike;
}

export interface GameInput {
  teams: [{ id: IdLike }, { id: IdLike }] | { id: IdLike }[];
  statistics: GamePlayerStatistic[];
  /** Optional: the order of the goals; a game without it has assists of 1. */
  events?: GameEvent[];
  /** From S26/27 the positional system counts by halves (docs/specs/halves.md). */
  season?: number;
  /** The half-time divider: goals of the order before the break. */
  halfTimeAfter?: number | null;
}

/**
 * How many assists of the player came before a goal after a header; with a team, only the
 * goals of that team (a dual player has a row in each).
 */
export function headAssistsOf(
  playerId: string,
  events: readonly GameEvent[] | undefined,
  teamId?: string,
) {
  return (events ?? [])
    .filter(
      event =>
        isAfterHeader(event) &&
        (teamId === undefined || String(event.teamId) === teamId),
    )
    .flatMap(event => goalHelpers(event))
    .filter(id => id === playerId).length;
}

/** The penalties and the own goals of a player that came after a header: each weighs 2. */
export interface HeaderExtras {
  penalties: number;
  own: number;
}

/** With a team, only the goals of the row of that team; an own goal is on the row of the rivals. */
export function headerExtrasOf(
  playerId: string,
  events: readonly GameEvent[] | undefined,
  teamId?: string,
): HeaderExtras {
  const count = (kind: 'penalty' | 'own') =>
    (events ?? []).filter(
      event =>
        event.kind === kind &&
        isAfterHeader(event) &&
        String(event.authorId) === playerId &&
        (teamId === undefined ||
          (String(event.teamId) === teamId) === (kind === 'penalty')),
    ).length;
  return { penalties: count('penalty'), own: count('own') };
}

type PointsStatistic = Pick<
  GamePlayerStatistic,
  'goalsByFoot' | 'goalsByHead' | 'goalsByPenalty' | 'goalsByOwn' | 'assists'
>;

/**
 * Points of a player for a game (GLOSSARY: Очки игрока); headAssists from headAssistsOf,
 * extras from headerExtrasOf.
 */
export function playerGamePoints(
  stat: PointsStatistic,
  headAssists: number,
  extras: Partial<HeaderExtras> = {},
) {
  return (
    (stat.goalsByFoot ?? 0) +
    (stat.goalsByHead ?? 0) * 2 +
    (stat.goalsByPenalty ?? 0) +
    (stat.assists ?? 0) +
    headAssists +
    (extras.penalties ?? 0) -
    (stat.goalsByOwn ?? 0) -
    (extras.own ?? 0)
  );
}

/**
 * Points of the old system: the same actions without own goals. ANCIENT has no such notion,
 * own goals are recorded from S26/27 for the new system only (owner 2026-12-22).
 */
export function ancientGamePoints(
  stat: PointsStatistic,
  headAssists: number,
  extras: Partial<HeaderExtras> = {},
) {
  return playerGamePoints({ ...stat, goalsByOwn: 0 }, headAssists, {
    ...extras,
    own: 0,
  });
}

/** The points of one row of the statistics for goals and assists, in a system. */
export function rowGamePoints(
  row: PointsStatistic & Pick<GamePlayerStatistic, 'playerId' | 'teamId'>,
  { events }: Pick<GameInput, 'events'>,
  positional: boolean,
) {
  const of = [String(row.playerId), events, String(row.teamId)] as const;
  const count = positional ? playerGamePoints : ancientGamePoints;
  return count(row, headAssistsOf(...of), headerExtrasOf(...of));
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

/** The half the player was injured in, as a field; nothing when he was not. */
function injuryOf(
  game: GameInput,
  playerId: string,
): { injuredInHalf?: 1 | 2 } {
  const half = game.statistics.find(
    s => String(s.playerId) === playerId && s.injuredInHalf,
  )?.injuredInHalf;
  return half === 1 || half === 2 ? { injuredInHalf: half } : {};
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

const scoredGoals = (
  stat: Pick<
    GamePlayerStatistic,
    'goalsByFoot' | 'goalsByHead' | 'goalsByPenalty'
  >,
): number =>
  (stat.goalsByFoot ?? 0) +
  (stat.goalsByHead ?? 0) * 2 +
  (stat.goalsByPenalty ?? 0);

/**
 * The score of the game from the table of the players, in the order of the teams: a head goal
 * weighs 2, an own goal goes to the opponent (GLOSSARY: «Счёт»). The order of the goals, when it
 * is known, adds what a penalty or an own goal after a header weighs more (S10.222).
 */
export function tableScore(game: {
  teams: readonly { id: IdLike }[];
  statistics: readonly Pick<
    GamePlayerStatistic,
    'teamId' | 'goalsByFoot' | 'goalsByHead' | 'goalsByPenalty' | 'goalsByOwn'
  >[];
  events?: readonly GameEvent[];
}): [number, number] {
  const ids = game.teams.map(team => team.id.toString());
  const score: [number, number] = [0, 0];
  for (const stat of game.statistics) {
    const side = ids.indexOf(stat.teamId.toString());
    if (side !== 0 && side !== 1) {
      throw new GameMetadataError(
        'UNKNOWN_TEAM',
        'Unexpected error occurred while calculating score metadata',
      );
    }
    score[side] += scoredGoals(stat);
    score[1 - side] += stat.goalsByOwn ?? 0;
  }
  for (const event of game.events ?? []) {
    const side = ids.indexOf(String(event.teamId));
    if (side === 0 || side === 1) score[side] += extraWeight(event);
  }
  return score;
}

/** What the totals of the players do not know: 1 more for a penalty or an own goal after a header. */
const extraWeight = (event: GameEvent) =>
  event.kind === 'head' ? 0 : goalWeight(event) - 1;

export function calculateGameMetadata(game: GameInput): IGameMetadata {
  const teamFirstIdHelper = game.teams.at(0)!.id.toString();
  const teamSecondIdHelper = game.teams.at(1)!.id.toString();

  // Rules of the league: GLOSSARY.md (a head goal weighs 2, an own goal
  // goes to the opponent and costs its author a point)
  const sumOf = (
    pick: (stat: GamePlayerStatistic) => number | undefined,
  ): number =>
    game.statistics.reduce((curr, stat) => curr + (pick(stat) ?? 0), 0);

  const totalPlayers: number = new Set(
    game.statistics.map(s => s.playerId.toString()),
  ).size;
  const totalGoalsByFoot: number = sumOf(s => s.goalsByFoot);
  const totalGoalsByHead: number = sumOf(s => s.goalsByHead);
  const totalGoalsByPenalty: number = sumOf(s => s.goalsByPenalty);
  const totalGoalsByOwn: number = sumOf(s => s.goalsByOwn);
  const totalAssists: number = sumOf(s => s.assists);

  const score = tableScore(game);
  const scoreIsDraw: boolean = score[0] === score[1];
  const scoreFirstDraft: number = score[0];
  const scoreSecondDraft: number = score[1];

  // Goals of the game: everything on the scoreboard, own goals included
  const totalGoals: number = scoreFirstDraft + scoreSecondDraft;
  // Points of the players: goals and assists, minus own goals
  const extras = (game.events ?? []).filter(e => extraWeight(e));
  const extraOf = (kind: GameEvent['kind']) =>
    extras.filter(e => e.kind === kind).length;
  const totalPoints: number =
    sumOf(scoredGoals) +
    extraOf('penalty') +
    totalAssists +
    sumOf(s => headAssistsOf(String(s.playerId), game.events)) -
    totalGoalsByOwn -
    extraOf('own');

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
  const mvpByGoalsIds: string[] = leadersBy(
    s =>
      scoredGoals(s) +
      headerExtrasOf(String(s.playerId), game.events, String(s.teamId))
        .penalties,
  );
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
    // Each rating system on its own (S10.110): they differ from S26/27
    const breakdown = playerPointsBreakdown(game, playerId);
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

      // The half of the injury (from S26/27): a transfer has it in one of his rows
      ...injuryOf(game, playerId),
      asCaptain: statistic.isCaptain,
      asFirstDraft,
      asSecondDraft,
      asDual: statistic.isDual,
      hasPosition: statistic.position,
      hasPositionDetail: statistic.positionDetail,
      // The outcome of ANCIENT (S10.116): the game of his team, a transfer by his halves;
      // the outcome of each system is in `ancient` / `positional`
      hasWon: breakdown.ancient.outcome === 'W',
      hasLose: breakdown.ancient.outcome === 'L',
      hasDraw: breakdown.ancient.outcome === 'D',
    };

    const totalAssists = statistic.assists;
    const totalGoalsByFoot = statistic.goalsByFoot;
    const totalGoalsByHead = statistic.goalsByHead;
    const totalGoalsByPenalty = statistic.goalsByPenalty;
    const totalGoalsByOwn = statistic.goalsByOwn;
    // A head goal weighs 2; an own goal is not a goal of its author
    const extras = headerExtrasOf(playerId, game.events);
    const totalGoals =
      totalGoalsByFoot +
      totalGoalsByHead * 2 +
      totalGoalsByPenalty +
      extras.penalties;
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
      totalPoints: playerGamePoints(statistic, headAssists, extras),
      ...(headAssists ? { totalAssistsForHead: headAssists } : {}),
      ...(firstGoals ? { totalFirstGoals: firstGoals } : {}),
      ...(winningGoals ? { totalWinningGoals: winningGoals } : {}),
    };

    const ratingOf = ({
      totalPoints,
      plusMinus,
      lastResult,
      outcome,
    }: SystemBreakdown) => ({
      totalPoints,
      plusMinus,
      lastResult,
      outcome,
    });

    playerGameResultMetadata = {
      ...playerGameResultMetadata,
      ...playerMetadataByGame,
      ...playerCommonTotalsMetadata,
      ancient: ratingOf(breakdown.ancient),
      // The positional system exists from S26/27 only (S10.127); a game without a
      // season (an old record, a test) is counted as before
      positional:
        game.season === undefined || hasPositionalSystem(game.season)
          ? ratingOf(breakdown.positional)
          : null,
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

// ---- Breakdown of the points (docs/specs/halves.md, «Прозрачность очков») ----------

/** The result of a game or a half for a team. */
export type TeamResult = 'won' | 'draw' | 'lost';

/** One line of the points of a player: what gave how much. The total is the sum of the lines. */
export type PointsLine =
  /** Goals and assists, both systems. */
  | {
      kind: 'goals';
      points: number;
      goalsByFoot: number;
      goalsByHead: number;
      goalsByPenalty: number;
      goalsByOwn: number;
      assists: number;
      assistsForHead: number;
      /** Of the penalties and of the own goals, those after a header (S10.222); absent when none. */
      penaltiesAfterHeader?: number;
      ownAfterHeader?: number;
    }
  /** The bonus of the role for the whole game: positional, before S26/27. */
  | {
      kind: 'game';
      points: number;
      role: EnumPlayerPosition | null;
      /** Null: a transfer player whose halves are not known, no result. */
      result: TeamResult | null;
    }
  /** The bonus of one half: positional, from S26/27. */
  | {
      kind: 'half';
      points: number;
      half: 1 | 2;
      teamId: string;
      role: EnumPlayerPosition | null;
      outcome: HalfOutcome;
      /** The score of the half for the team of the player; null when the order is not known. */
      score: [number, number] | null;
    };

/** One rating system of one game for a player: points (as lines), plus-minus and LR. */
export interface SystemBreakdown {
  lines: PointsLine[];
  totalPoints: number;
  plusMinus: number;
  lastResult: number;
  /** The outcome of the game for the player in this system (GLOSSARY «Исход», S10.116). */
  outcome: GameOutcome;
}

export interface PlayerPointsBreakdown {
  /** The game is counted by halves (S26/27 and later). */
  byHalves: boolean;
  /** A transfer player: the 1st half for one team and the 2nd for the other, both known. */
  switchedTeam: boolean;
  /**
   * Some half needed its score (from the order of the goals and the divider) or the
   * halves of a transfer, and they are not known: it counts 0. A published game S26/27
   * never has it (P-01, P-09); an old game with a transfer has it until its halves are entered.
   */
  unknownHalves: boolean;
  ancient: SystemBreakdown;
  positional: SystemBreakdown;
}

/** The score of the game by team, from the statistics (an own goal counts for the rivals). */
function scoreByTeam(game: GameInput): Map<string, number> {
  const ids = game.teams.map(t => String(t.id));
  const score = new Map(ids.map(id => [id, 0]));
  for (const stat of game.statistics) {
    const team = String(stat.teamId);
    const rival = ids.find(id => id !== team);
    const own =
      (stat.goalsByFoot ?? 0) +
      (stat.goalsByHead ?? 0) * 2 +
      (stat.goalsByPenalty ?? 0);
    score.set(team, (score.get(team) ?? 0) + own);
    if (rival)
      score.set(rival, (score.get(rival) ?? 0) + (stat.goalsByOwn ?? 0));
  }
  for (const event of game.events ?? []) {
    const team = String(event.teamId);
    if (score.has(team)) score.set(team, score.get(team)! + extraWeight(event));
  }
  return score;
}

/** The score of each half by team; null when the order of the goals or the divider is unknown. */
export function halfScores(
  game: GameInput,
): [Map<string, number>, Map<string, number>] | null {
  if (
    !game.events ||
    game.halfTimeAfter === null ||
    game.halfTimeAfter === undefined
  ) {
    return null;
  }
  const ids = game.teams.map(t => String(t.id));
  const halves: [Map<string, number>, Map<string, number>] = [
    new Map(ids.map(id => [id, 0])),
    new Map(ids.map(id => [id, 0])),
  ];
  game.events.forEach((event, index) => {
    const half = halves[index < game.halfTimeAfter! ? 0 : 1];
    const team = String(event.teamId);
    if (half.has(team)) half.set(team, half.get(team)! + goalWeight(event));
  });
  return halves;
}

const resultOf = (own: number, rival: number): TeamResult =>
  own > rival ? 'won' : own < rival ? 'lost' : 'draw';
const signOf = (result: TeamResult | null) =>
  result === 'won' ? 1 : result === 'lost' ? -1 : 0;
const LETTER: Record<TeamResult, GameOutcome> = {
  won: 'W',
  draw: 'D',
  lost: 'L',
};
/** The outcome by the sign of the balance of the halves (GLOSSARY «Исход»). */
const outcomeOfBalance = (balance: number): GameOutcome =>
  balance > 0 ? 'W' : balance < 0 ? 'L' : 'D';

/**
 * What a player got out of a game in both rating systems, line by line (docs/specs/halves.md).
 * One function for the wizard, the page of the game and the ratings: the total is the sum of
 * the lines. ANCIENT looks at the halves only for a transfer player; POSITIONAL does from
 * S26/27, and for a transfer player in every season.
 */
export function playerPointsBreakdown(
  game: GameInput,
  playerId: string,
): PlayerPointsBreakdown {
  const ids = game.teams.map(t => String(t.id));
  const rows = game.statistics.filter(s => String(s.playerId) === playerId);
  const score = scoreByTeam(game);
  const diffOf = (team: string, by = score) => {
    const rival = ids.find(id => id !== team) ?? team;
    return (by.get(team) ?? 0) - (by.get(rival) ?? 0);
  };
  const matchResultOf = (team: string) => {
    const diff = diffOf(team);
    return resultOf(diff, 0);
  };

  const sum = (pick: (s: GamePlayerStatistic) => number | undefined) =>
    rows.reduce((total, row) => total + (pick(row) ?? 0), 0);
  const assistsForHead = headAssistsOf(playerId, game.events);
  const extras = headerExtrasOf(playerId, game.events);
  const goalsLine: PointsLine = {
    kind: 'goals',
    goalsByFoot: sum(s => s.goalsByFoot),
    goalsByHead: sum(s => s.goalsByHead),
    goalsByPenalty: sum(s => s.goalsByPenalty),
    goalsByOwn: sum(s => s.goalsByOwn),
    assists: sum(s => s.assists),
    assistsForHead,
    ...(extras.penalties ? { penaltiesAfterHeader: extras.penalties } : {}),
    ...(extras.own ? { ownAfterHeader: extras.own } : {}),
    points: rows.reduce(
      (total, row) => total + playerGamePoints(row, 0),
      assistsForHead + extras.penalties - extras.own,
    ),
  };

  // A transfer player (two rows, GLOSSARY «Переходящий игрок») plays the 1st half for one
  // team and the 2nd for the other, in every season: both systems count him by halves
  // (decision of the owner 2026-12-21). An ordinary player is counted by the whole game in
  // ANCIENT, and in POSITIONAL before S26/27.
  const isTransfer = rows.length > 1;
  const byHalves = isHalvesSeason(game.season);
  const switchedTeam = isTransfer && isSwitch(rows);
  const scores = halfScores(game);
  // Some half needed its score, or the halves of a transfer, and they are not known: it counts 0
  let unknownHalves = false;

  // The rows of the halves: the row of the player in the half, and the score of the half for him
  const halfOf = (half: 1 | 2) => {
    const row = rows.find(r => halvesOf(rowOf(r))[half - 1]);
    if (!row) return null;
    const team = String(row.teamId);
    const halfScore = scores?.[half - 1];
    return {
      row,
      team,
      role: halvesOf(rowOf(row))[half - 1]?.position ?? null,
      injured: row.injuredInHalf === half,
      score: halfScore
        ? ([
            halfScore.get(team) ?? 0,
            halfScore.get(ids.find(id => id !== team) ?? team) ?? 0,
          ] as [number, number])
        : null,
    };
  };
  const halvesOfPlayer = [halfOf(1), halfOf(2)] as const;

  // ANCIENT: no bonus; plus-minus and LR by the whole game, by the halves for a transfer
  // (injuries change nothing in ANCIENT)
  // ANCIENT knows no own goals (owner 2026-12-22): its line drops them and their −1
  const ancientGoals: PointsLine = {
    ...goalsLine,
    goalsByOwn: 0,
    points: goalsLine.points + goalsLine.goalsByOwn + extras.own,
  };
  delete ancientGoals.ownAfterHeader;
  const ancient: SystemBreakdown = {
    lines: [ancientGoals],
    totalPoints: ancientGoals.points,
    plusMinus: 0,
    lastResult: 0,
    outcome: '?',
  };
  if (!isTransfer && rows.length) {
    const team = String(rows[0].teamId);
    ancient.plusMinus = diffOf(team);
    ancient.lastResult = signOf(matchResultOf(team));
    ancient.outcome = LETTER[matchResultOf(team)];
  } else if (switchedTeam && scores) {
    for (const half of halvesOfPlayer) {
      if (!half?.score) continue;
      const [own, rival] = half.score;
      ancient.plusMinus += own - rival;
      ancient.lastResult += signOf(resultOf(own, rival)) * HALF_SHARE;
    }
    ancient.outcome = outcomeOfBalance(ancient.lastResult);
  } else if (isTransfer) {
    unknownHalves = true;
  }

  // POSITIONAL of an ordinary player before S26/27: the whole game, the full bonus of the role
  if (!isTransfer && (!byHalves || !rows.length)) {
    const role = rows.length
      ? (halvesOf(rowOf(rows[0])).find(h => h)?.position ?? null)
      : null;
    const result = rows.length ? matchResultOf(String(rows[0].teamId)) : null;
    const bonus = getPointsByPosition({
      hasPosition: role,
      hasWon: result === 'won',
      hasLose: result === 'lost',
      hasDraw: result === 'draw',
    });
    const gameLine: PointsLine = { kind: 'game', role, result, points: bonus };
    return {
      byHalves,
      switchedTeam: false,
      unknownHalves,
      ancient,
      positional: {
        lines: [goalsLine, gameLine],
        totalPoints: goalsLine.points + bonus,
        plusMinus: ancient.plusMinus,
        lastResult: ancient.lastResult,
        outcome: ancient.outcome,
      },
    };
  }

  // A transfer whose halves are not known (an old game without the halves, a game without
  // the order of the goals): no result, no bonus, no plus-minus, rather than a guess
  if (isTransfer && !(switchedTeam && scores)) {
    unknownHalves = true;
    const gameLine: PointsLine = {
      kind: 'game',
      role: null,
      result: null,
      points: 0,
    };
    return {
      byHalves,
      switchedTeam,
      unknownHalves,
      ancient,
      positional: {
        lines: [goalsLine, gameLine],
        totalPoints: goalsLine.points,
        plusMinus: 0,
        lastResult: 0,
        outcome: '?',
      },
    };
  }

  // POSITIONAL by halves: an ordinary player from S26/27, a transfer in every season
  const halfLines: PointsLine[] = [];
  let plusMinus = 0;
  let lastResult = 0;
  const playedWhole =
    !isTransfer &&
    halvesOfPlayer.every(h => h && !h.injured) &&
    halvesOfPlayer[0]?.team === halvesOfPlayer[1]?.team;
  // Who did not play the whole game for one team (an injury, a transfer) is counted by the
  // score of each half he finished; the others by the game (owner 2026-12-21, S10.115)
  const byOwnHalves = isTransfer || !playedWhole;
  let finishedHalves = 0;
  for (const [index, half] of halvesOfPlayer.entries()) {
    if (!half) continue;
    const result: TeamResult =
      byOwnHalves && half.score
        ? resultOf(half.score[0], half.score[1])
        : matchResultOf(half.team);
    const outcome: HalfOutcome = half.injured ? 'injured' : result;
    const points = halfBonus(half.role, outcome);
    halfLines.push({
      kind: 'half',
      half: (index + 1) as 1 | 2,
      teamId: half.team,
      role: half.role,
      outcome,
      score: half.score,
      points,
    });
    if (half.injured) continue;
    finishedHalves += 1;
    lastResult += signOf(result) * HALF_SHARE;
    if (half.score) {
      plusMinus += half.score[0] - half.score[1];
    } else if (playedWhole) {
      // Both halves for one team: their sum is the score of the game, known without the order
      plusMinus += diffOf(half.team) * HALF_SHARE;
    } else {
      unknownHalves = true;
    }
  }
  return {
    byHalves,
    switchedTeam,
    unknownHalves,
    ancient,
    positional: {
      lines: [goalsLine, ...halfLines],
      totalPoints: halfLines.reduce((t, l) => t + l.points, goalsLine.points),
      plusMinus,
      lastResult,
      // No half finished: injured, nobody can say whether he won
      outcome: !finishedHalves
        ? 'I'
        : playedWhole
          ? LETTER[matchResultOf(halvesOfPlayer[0]!.team)]
          : outcomeOfBalance(lastResult),
    },
  };
}

/** Two rows of one player: the 1st half for one team, the 2nd for the other (P-08). */
function isSwitch(rows: GamePlayerStatistic[]): boolean {
  if (rows.length !== 2 || String(rows[0].teamId) === String(rows[1].teamId)) {
    return false;
  }
  const [a, b] = rows.map(r => halvesOf(rowOf(r)));
  return (
    (!!a[0] && !a[1] && !b[0] && !!b[1]) || (!!b[0] && !b[1] && !a[0] && !!a[1])
  );
}

function rowOf(row: GamePlayerStatistic) {
  return {
    playerId: String(row.playerId),
    teamId: String(row.teamId),
    halves: row.halves,
    position: row.position,
    positionDetail: row.positionDetail,
  };
}
