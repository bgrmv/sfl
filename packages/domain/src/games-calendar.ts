import { saturdaysOfSeason, seasonLabel, seasonOf } from './season-calendar.js';
import { seasonSchedule } from './season-schedule.js';

/** What everybody may know about a game: a draft or a game on review is never passed here. */
export interface CalendarGame {
  season: number;
  number: number;
  status: 'published' | 'skipped';
  score?: readonly [number, number];
  /** The public reason of a skipped week. */
  reason?: string;
}

/** A whole day in the calendar of a person (GLOSSARY: Подписка на игры). No names of people. */
export interface CalendarEvent {
  /** The same for the same week for ever: a calendar replaces the event instead of adding one. */
  id: string;
  /** The calendar day, `2026-12-26`. */
  day: string;
  title: string;
  text: string;
  /** The page of a published game. */
  url?: string;
  kind: 'played' | 'planned' | 'skipped';
}

const AHEAD_MS = 8 * 7 * 86_400_000;

/** The season of today, and the next one from eight weeks before its first Saturday. */
export function gamesCalendarSeasons(today: Date): number[] {
  const now = seasonOf(today);
  const ahead = seasonOf(new Date(today.getTime() + AHEAD_MS));
  return now === ahead ? [now] : [now, ahead];
}

function eventOf(
  season: number,
  number: number,
  day: string,
  game: CalendarGame | undefined,
  site: string,
): CalendarEvent {
  const id = `game-${season}-${number}`;
  const text = `Season ${seasonLabel(season)}`;
  if (game?.status === 'skipped') {
    return {
      id,
      day,
      title: 'No SFL game this Saturday',
      text: game.reason ? `${text}. ${game.reason}` : text,
      kind: 'skipped',
    };
  }
  const title = `SFL game ${number}`;
  if (!game) return { id, day, title, text, kind: 'planned' };
  return {
    id,
    day,
    title: game.score ? `${title}, ${game.score.join(':')}` : title,
    text,
    url: `${site}/games/details/${season}/${number}`,
    kind: 'played',
  };
}

const find = (games: readonly CalendarGame[], season: number, number: number) =>
  games.find(g => g.season === season && g.number === number);

/** Every Saturday of the seasons of the subscription, the oldest first. */
export function gamesCalendar(
  games: readonly CalendarGame[],
  today: Date,
  site: string,
): CalendarEvent[] {
  return gamesCalendarSeasons(today).flatMap(season =>
    saturdaysOfSeason(season).map((saturday, i) =>
      eventOf(
        season,
        i + 1,
        saturday.toISOString().slice(0, 10),
        find(games, season, i + 1),
        site,
      ),
    ),
  );
}

/** The next game of the schedule: today or later, not skipped and not published. */
export function nextCalendarGame(
  games: readonly CalendarGame[],
  today: Date,
  site: string,
): CalendarEvent | null {
  for (const season of gamesCalendarSeasons(today)) {
    const week = seasonSchedule(
      season,
      games
        .filter(g => g.season === season)
        .map(g => ({ number: g.number, status: g.status, statistics: 0 })),
      today,
    ).find(w => w.next);
    if (week) return eventOf(season, week.number, week.day, undefined, site);
  }
  return null;
}
