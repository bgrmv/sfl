/**
 * The approximate calendar of the captains tournament (GLOSSARY: «Прогноз календаря», S10.137):
 * the rest of the regular stage if every Saturday took the first suggestion. It is not kept
 * anywhere and has no dates: every published game and every skipped week changes it.
 */
import type { CalendarEntry } from './captains-calendar.js';
import {
  REGULAR_STAGE_GAMES,
  planRegularStage,
  regularStage,
  suggestCaptainPairs,
  type TournamentGame,
  type TournamentOptions,
} from './captains-tournament.js';
import { saturdaysOfSeason } from './season-calendar.js';

export interface ProjectedGame {
  /** The place in the queue of the regular stage: 1 is its first game, played or not. */
  order: number;
  /** The captain of the first draft. */
  first: string;
  second: string;
  /** The number of the game in the calendar of the organizer; null: not from the calendar. */
  calendar: number | null;
}

/** The games left of the regular stage, in order; each one counts as played for the next one. */
export function projectRegularStage(
  games: readonly TournamentGame[],
  pool: readonly string[],
  {
    regularGames = REGULAR_STAGE_GAMES,
    calendar = [],
  }: TournamentOptions & { calendar?: readonly CalendarEntry[] } = {},
): ProjectedGame[] {
  const played = regularStage(games, regularGames);
  // One plan covers the whole stage: its first game is the suggestion, the rest stays valid
  const plan = calendar.length
    ? null
    : planRegularStage(played, pool, [], { regularGames });
  if (plan)
    return plan.map(([first, second], i) => ({
      order: played.length + i + 1,
      first,
      second,
      calendar: null,
    }));
  const ahead: ProjectedGame[] = [];
  let week = played.at(-1)?.number ?? 0;
  for (let order = played.length + 1; order <= regularGames; order++) {
    const [next] = suggestCaptainPairs(played, pool, [], {
      regularGames,
      calendar,
      limit: 1,
      plan: false,
    });
    if (!next) break;
    const { first, second } = next;
    ahead.push({ order, first, second, calendar: next.calendar });
    played.push({
      number: ++week,
      first,
      second,
      scoreFirst: 0,
      scoreSecond: 0,
    });
  }
  return ahead;
}

export interface SaturdaysCheck {
  /** Saturdays of the season without a published game that are not skipped. */
  left: number;
  /** Games the tournament still has to play. */
  needed: number;
  /** Games that do not fit into the season; 0 when all of them do. */
  short: number;
}

/**
 * Whether the rest of the tournament fits into the season: one game a Saturday, a skipped week
 * moves the queue. A past Saturday without a game counts as left: its game is not entered yet.
 */
export function saturdaysCheck(
  season: number,
  {
    published,
    skipped,
    regularLeft,
    playoffLeft,
  }: {
    /** The numbers of the published games of the season, of the tournament or not. */
    published: readonly number[];
    skipped: readonly number[];
    regularLeft: number;
    playoffLeft: number;
  },
): SaturdaysCheck {
  const total = saturdaysOfSeason(season).length;
  const taken = new Set(
    [...published, ...skipped].filter(n => n >= 1 && n <= total),
  );
  const left = total - taken.size;
  const needed = regularLeft + playoffLeft;
  return { left, needed, short: Math.max(0, needed - left) };
}
