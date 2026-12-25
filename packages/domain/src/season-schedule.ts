import { saturdaysOfSeason } from './season-calendar.js';

/**
 * What a Saturday of the schedule is (GLOSSARY: Расписание): ahead without a game, passed without
 * a game, or the status of its game. A new game without statistics is not a game yet.
 */
export type ScheduleState =
  'planned' | 'waiting' | 'draft' | 'review' | 'published' | 'skipped';

export interface ScheduleGame {
  number: number;
  status: string;
  /** The number of the rows of its statistics. */
  statistics: number;
}

export interface ScheduleWeek {
  number: number;
  /** The calendar day, `2026-12-26`. */
  day: string;
  state: ScheduleState;
  /** Today or later. */
  ahead: boolean;
  /** The nearest Saturday that still has its game to play. */
  next: boolean;
  /** Nobody fills the game, so the week can be marked as skipped. */
  canSkip: boolean;
  canRestore: boolean;
}

function stateOf(game: ScheduleGame | undefined, ahead: boolean) {
  switch (game?.status) {
    case 'review':
    case 'published':
    case 'skipped':
      return game.status;
  }
  if (game?.statistics) return 'draft';
  return ahead ? 'planned' : 'waiting';
}

/** Every Saturday of a season, game 1 first; the days are UTC, as in the calendar of the league. */
export function seasonSchedule(
  season: number,
  games: readonly ScheduleGame[],
  today: Date,
): ScheduleWeek[] {
  const saved = new Map(games.map(g => [g.number, g]));
  const limit = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  let nextFound = false;
  return saturdaysOfSeason(season).map((saturday, i) => {
    const number = i + 1;
    const ahead = saturday.getTime() >= limit;
    const state = stateOf(saved.get(number), ahead);
    const next =
      !nextFound && ahead && state !== 'skipped' && state !== 'published';
    nextFound ||= next;
    return {
      number,
      day: saturday.toISOString().slice(0, 10),
      state,
      ahead,
      next,
      canSkip: state === 'planned' || state === 'waiting',
      canRestore: state === 'skipped',
    };
  });
}
