import {
  FIRST_SEASON,
  saturdaysOfSeason,
  seasonOf,
  weeksInSeason,
} from './season-calendar.js';

/** The league plays since 1980; the seasons before `FIRST_SEASON` are an archive without statistics. */
export const FIRST_ARCHIVE_SEASON = 1980;

/**
 * Where a past Saturday is on the way to the statistics (GLOSSARY: Очередь обработки): it waits
 * for its game, the game is being filled or confirmed, it is published, or there was no game.
 */
export type QueueState = 'waiting' | 'started' | 'published' | 'skipped';

export interface QueueGame {
  id: string;
  season: number;
  number: number;
  status: string;
  /** The beginning of its note, empty without one. */
  note: string;
}

export interface QueueWeek {
  season: number;
  number: number;
  state: QueueState;
  gameId: string | null;
  note: string;
}

export type QueueShow =
  'waiting' | 'note' | 'no-note' | 'started' | 'processed';

export interface QueueSeason extends Record<QueueState, number> {
  season: number;
}

export interface QueueSummary extends Record<QueueState, number> {
  /** The past Saturdays since the first season with statistics. */
  total: number;
  /** The waiting weeks that have a note. */
  withNote: number;
  /** The Saturdays of 1980-2010. */
  archive: number;
  seasons: QueueSeason[];
  next: { season: number; number: number } | null;
}

function stateOf(game: QueueGame | undefined): QueueState {
  switch (game?.status) {
    case 'draft':
    case 'review':
      return 'started';
    case 'published':
    case 'skipped':
      return game.status;
    // A game without statistics is still only a note
    default:
      return 'waiting';
  }
}

/** The past Saturdays since `FIRST_SEASON`, the newest first; today is not past yet. */
export function processQueue(
  games: readonly QueueGame[],
  today: Date,
): QueueWeek[] {
  const key = (season: number, number: number) => `${season}/${number}`;
  const saved = new Map(games.map(g => [key(g.season, g.number), g]));
  const limit = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  const weeks: QueueWeek[] = [];
  for (let season = seasonOf(today); season >= FIRST_SEASON; season--) {
    const saturdays = saturdaysOfSeason(season);
    for (let number = saturdays.length; number > 0; number--) {
      if (saturdays[number - 1].getTime() >= limit) continue;
      const game = saved.get(key(season, number));
      weeks.push({
        season,
        number,
        state: stateOf(game),
        gameId: game?.id ?? null,
        note: game?.note ?? '',
      });
    }
  }
  return weeks;
}

/** The weeks of a filter, in the order of the queue. */
export function queueWeeks(
  weeks: readonly QueueWeek[],
  show: QueueShow,
  season?: number,
): QueueWeek[] {
  return weeks.filter(w => {
    if (season !== undefined && w.season !== season) return false;
    switch (show) {
      case 'started':
        return w.state === 'started';
      case 'processed':
        return w.state === 'published' || w.state === 'skipped';
      case 'note':
        return w.state === 'waiting' && !!w.note;
      case 'no-note':
        return w.state === 'waiting' && !w.note;
      case 'waiting':
        return w.state === 'waiting';
    }
  });
}

export function queueSummary(weeks: readonly QueueWeek[]): QueueSummary {
  const none = () => ({ waiting: 0, started: 0, published: 0, skipped: 0 });
  const all = none();
  const seasons = new Map<number, QueueSeason>();
  for (const { season, state } of weeks) {
    const own = seasons.get(season) ?? { season, ...none() };
    own[state]++;
    all[state]++;
    seasons.set(season, own);
  }
  let archive = 0;
  for (let y = FIRST_ARCHIVE_SEASON; y < FIRST_SEASON; y++)
    archive += weeksInSeason(y);
  const noted = queueWeeks(weeks, 'note');
  const next = noted[0] ?? weeks.find(w => w.state === 'waiting');
  return {
    ...all,
    total: weeks.length,
    withNote: noted.length,
    archive,
    seasons: [...seasons.values()].sort((a, b) => a.season - b.season),
    next: next ? { season: next.season, number: next.number } : null,
  };
}
