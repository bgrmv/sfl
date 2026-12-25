import {
  EnumPlayerPosition,
  EnumPlayerPositionDetail,
  type GameForecast,
  type MvpPlace,
} from '@sfl/schemas';

export interface IRatingSystem {
  /**
   * +/- Statistics
   *
   * The goal difference of the player's team in the game: own team's score
   * minus the opponent's. Time on the field is not tracked.
   *
   * Represents players impact.
   */
  plusMinus: number;

  /**
   * LR: Last Result Statistics
   *
   * +1 point if your team won the match
   * -1 point if your team lost the match
   *
   * Represents the outcome (common result) of the games.
   */
  lastResult: number;

  /**
   * Total Points Statistics
   *
   * Represents the total points accumulated by the player.
   *
   * This value is calculated individually for different rating systems,
   * reflecting the player's performance across various metrics.
   */
  totalPoints: number;
}

export interface IAncientRatingSystem extends IRatingSystem {
  /**
   * Total Points Statistics
   *
   * Represents the total points accumulated by the player.
   *
   * This value is calculated individually for different rating systems,
   * reflecting the player's performance across various metrics.
   *
   * +1 points for assist
   * +1 points for regular goal or penalty
   * +2 points for goal by head
   * -1 point for own goal
   */
  totalPoints: number;
}

export interface IPositionalRatingSystem extends IRatingSystem {
  /**
   * Total Points Statistics
   *
   * Represents the total points accumulated by the player.
   *
   * This value is calculated individually for different rating systems,
   * reflecting the player's performance across various metrics.
   *
   * GL: Goalkeeper
   * +4 if game is won
   * -4 if game is lost
   *
   * D: Defender
   * +3 if game is won
   * -3 if game is lost
   *
   * M: Midfielder | Winger
   * +2 if game is won
   * -2 if game is lost
   *
   * F: Forward
   * +1 if game is won
   * -1 if game is lost
   *
   * +1 points for assist
   * +1 points for regular goal or penalty, +2 for goal by head
   * -1 point for own goal
   */
  totalPoints: number;
}

export interface IPlayerMetadataByGame {
  isMvp: boolean;
  isMvpByGoals: boolean;
  isMvpByAssists: boolean;
  /** The medal of the MVP from the season S26/27 (S10.101): 1 gold, 2 silver, 3 bronze. */
  mvpPlace: MvpPlace | null;

  /** The half he was injured in (from S26/27); absent when he was not. */
  injuredInHalf?: 1 | 2;

  asCaptain: boolean;
  asDual: boolean;
  asFirstDraft: boolean;
  asSecondDraft: boolean;

  hasWon: boolean;
  hasDraw: boolean;
  hasLose: boolean;
  hasPosition: null | EnumPlayerPosition;
  hasPositionDetail: null | EnumPlayerPositionDetail;
}

export interface IPlayerCommonTotalsMetadata {
  totalGoalsByFoot: number;
  totalGoalsByHead: number;
  totalGoalsByPenalty: number;
  totalGoalsByOwn: number;
  totalGoals: number;
  totalAssists: number;
  totalPoints: number;
  /** Assists before a goal by head: each is worth one point more (S10.27). Absent when 0. */
  totalAssistsForHead?: number;
  /** The first goal of the game, by the order (S10.97); absent when 0 or without the order. */
  totalFirstGoals?: number;
  /** The winning goal of the game, by the order (S10.97); absent when 0. */
  totalWinningGoals?: number;
}

export interface IPlayerMetadata extends Omit<
  IPlayerCommonTotalsMetadata,
  'totalPoints'
> {
  totalGames: number;
  totalWonGames: number;
  totalDraws: number;
  totalLostGames: number;

  totalPlayedAsDual: number;
  totalPlayedAsCaptain: number;
  totalPlayedAsFirstDraft: number;
  totalPlayedAsSecondDraft: number;

  totalMvp: number;
  totalMvpByGoals: number;
  totalMvpByAssists: number;
  /** The medals of MVP from the season S26/27 (S10.101); each is counted in `totalMvp` too. */
  totalMvpGold: number;
  totalMvpSilver: number;
  totalMvpBronze: number;

  /** Counters only, no points yet (S10.97): an own goal is nobody's first or winning goal. */
  totalFirstGoals: number;
  totalWinningGoals: number;

  gamesIds: string[];
  gamesResults: (1 | 0 | -1)[];
  gamesMaxWinStreak: number;
  gamesMaxDraftStreak: number;
  gamesMaxLostStreak: number;

  /**
   * List of games where the player served as captain.
   *
   * Example:
   * [
   *   gameId-1, // Game ID 1 where the player was captain
   *   gameId-n  // Game ID n where the player was captain
   * ]
   */
  captainedGamesIds: string[];

  /**
   * Captained by statistics: Count of how many times each player was under the captaincy.
   *
   * Example:
   * [
   *   playerId-1,
   *   playerId-n,
   * ]
   */
  captainedByPlayersIds: string[];

  /** The outcomes of each system are in it from S10.116; the counters above are those of ANCIENT. */
  ancientRatingSystem: IAncientRatingSystem & Partial<ISystemOutcomes>;
  /**
   * Only with a game of the positional system (from S26/27, S10.127): a season before it and a
   * career without such games have none, not a block of zeros (S10.133).
   */
  positionalRatingSystem?: IPositionalRatingSystem & Partial<ISystemOutcomes>;
}

/**
 * The outcome of a game for a player in a rating system (GLOSSARY «Исход», S10.116):
 * W won, D draw, L lost, I injured (no half finished: nobody can say whether he won),
 * ? unknown (a transfer whose halves are not entered).
 */
export type GameOutcome = 'W' | 'D' | 'L' | 'I' | '?';

/** One game in one rating system: the numbers and the outcome. */
export interface IGameRating extends IRatingSystem {
  /** Absent in a game calculated before S10.116: then the flags `hasWon`… give it. */
  outcome?: GameOutcome;
}

/**
 * The points, plus-minus and LR of one game in each rating system (S10.110): the systems
 * count differently from S26/27. A game calculated before has none; its season
 * contribution is then calculated from the flags of the game, as before.
 */
export interface IPlayerGameRatings {
  ancient?: IGameRating;
  /**
   * `null`: the game has no positional system, a season before S26/27 (S10.127); it adds
   * nothing to the positional numbers of a season, not even an outcome.
   */
  positional?: IGameRating | null;
}

/**
 * The outcomes of a season in one rating system (GLOSSARY «Исходы сезона», «Форма»,
 * «Серия», S10.116): each system has its own. A season stored before has none.
 */
export interface ISystemOutcomes {
  totalWonGames: number;
  totalDraws: number;
  totalLostGames: number;
  totalInjuries: number;
  /** The outcome of each game of `gamesIds`, in the same order. */
  gamesOutcomes: GameOutcome[];
  /**
   * The places in `gamesOutcomes` of the games he was injured in, whatever the outcome
   * (positional only, owner 2026-12-22); absent when none.
   */
  gamesInjured?: number[];
  gamesMaxWinStreak: number;
  gamesMaxDraftStreak: number;
  gamesMaxLostStreak: number;
}

export type TPlayerMetadata = {
  byGame: Record<
    `${number}:${number}`,
    IPlayerMetadataByGame & IPlayerCommonTotalsMetadata & IPlayerGameRatings
  >;
  bySeason: Record<number, IPlayerMetadata>;
  byCareer: IPlayerMetadata;
};

export { EnumPlayerPosition, EnumPlayerPositionDetail };

export const RATING_SYSTEM_DEFAULT:
  IAncientRatingSystem | IPositionalRatingSystem = Object.freeze({
  plusMinus: 0,
  lastResult: 0,
  totalPoints: 0,
});

export const METADATA_BY_GAME_DEFAULT: IPlayerMetadataByGame = Object.freeze({
  isMvp: false,
  isMvpByGoals: false,
  isMvpByAssists: false,
  mvpPlace: null,

  asCaptain: false,
  asDual: false,
  asFirstDraft: false,
  asSecondDraft: false,

  hasWon: false,
  hasDraw: false,
  hasLose: false,
  hasPosition: null,
  hasPositionDetail: null,

  totalPoints: 0,
});

export const METADATA_COMMON_TOTALS_GAME_DEFAULT: IPlayerCommonTotalsMetadata =
  Object.freeze({
    totalAssists: 0,
    totalGoalsByFoot: 0,
    totalGoalsByHead: 0,
    totalGoalsByPenalty: 0,
    totalGoalsByOwn: 0,
    totalGoals: 0,
    totalPoints: 0,
  });

export const METADATA_DEFAULT: IPlayerMetadata = Object.freeze({
  ...METADATA_COMMON_TOTALS_GAME_DEFAULT,

  totalGames: 0,
  totalWonGames: 0,
  totalDraws: 0,
  totalLostGames: 0,
  totalPlayedAsDual: 0,
  totalPlayedAsCaptain: 0,
  totalPlayedAsFirstDraft: 0,
  totalPlayedAsSecondDraft: 0,

  totalMvp: 0,
  totalMvpByGoals: 0,
  totalMvpByAssists: 0,
  totalMvpGold: 0,
  totalMvpSilver: 0,
  totalMvpBronze: 0,
  totalFirstGoals: 0,
  totalWinningGoals: 0,

  gamesIds: [],
  gamesResults: [],
  gamesMaxWinStreak: 0,
  gamesMaxDraftStreak: 0,
  gamesMaxLostStreak: 0,

  /**
   * List of games where the player served as captain.
   *
   * Example:
   * [
   *   gameId-1, // Game ID 1 where the player was captain
   *   gameId-n  // Game ID n where the player was captain
   * ]
   */
  captainedGamesIds: [],
  /**
   * Captained by statistics: Count of how many times each player was under the captaincy.
   *
   * Example:
   * [
   *   playerId-1,
   *   playerId-n,
   * ]
   */
  captainedByPlayersIds: [],
  ancientRatingSystem: { ...RATING_SYSTEM_DEFAULT },
  // No positional block: it comes with the first game of the system, from S26/27 (S10.133)
});

export interface IPlayerGameResultMetadata
  extends
    IPlayerMetadataByGame,
    IPlayerCommonTotalsMetadata,
    IPlayerGameRatings {
  errors: { name: string; message: string; date: Date }[];
}

export interface IGameMetadata {
  // Common
  totalPlayers: number;
  totalGoals: number;
  totalGoalsByFoot: number;
  totalGoalsByHead: number;
  totalGoalsByPenalty: number;
  totalGoalsByOwn: number;
  totalAssists: number;
  totalPoints: number;

  // Team
  teamWon: string | null; // null if scoreIsDraw
  teamLost: string | null; // null if scoreIsDraw
  isTeamFromFirstDraftWon: boolean;
  isTeamFromFirstDraftLost: boolean;
  isTeamFromSecondDraftWon: boolean;
  isTeamFromSecondDraftLost: boolean;

  // Score
  score: [number, number];
  scoreIsDraw: boolean;
  scoreFirstDraft: number;
  scoreSecondDraft: number;

  // Captains
  captainFirstDraft: string;
  captainSecondDraft: string;
  captainWon: string | null; // null if scoreIsDraw
  captainLost: string | null; // null if scoreIsDraw
  isCaptainFirstDraftWon: boolean;
  isCaptainFirstDraftDraw: boolean;
  isCaptainFirstDraftLost: boolean;
  isCaptainSecondDraftWon: boolean;
  isCaptainSecondDraftDraw: boolean;
  isCaptainSecondDraftLost: boolean;

  // Players
  playerIdsOfFirstDraft: string[];
  playerIdsOfSecondDraft: string[];
  playersByPosition?: {
    [key in EnumPlayerPosition]: number;
  };
  players: Record<string, IPlayerGameResultMetadata>;
  /** The snapshot of the publication (S10.148): a calculation of the metadata keeps it as it is. */
  forecast?: GameForecast;

  // Mvp
  mvpByGoalsIds: string[];
  mvpByGoalsHeadIds: string[];
  mvpByAssistsIds: string[];
  mvpListIds: string[];
  /** Who got the medals of MVP (S10.101); empty before the season S26/27. */
  mvpGoldIds: string[];
  mvpSilverIds: string[];
  mvpBronzeIds: string[];
}
