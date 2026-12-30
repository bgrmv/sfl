/**
 * Calendar of the league (GLOSSARY.md: «Сезон», «Номер матча»).
 *
 * A season starts on the first Saturday from 1 December on (1 December itself when it is a
 * Saturday, owner 2026-12-19) and is named by the year it
 * ends: S26 runs from 6 December 2025 to 28 November 2026, S27 starts on 5 December 2026.
 * Game 1 is that Saturday, then one game every Saturday (52 or 53 a season). The same weeks
 * are used by the ANCIENT and POSITIONAL scoring systems.
 *
 * All dates are calendar days in UTC: the league plays in the afternoon, so the UTC day of
 * `playedAt` is the Saturday of the game.
 */
import type { GameKind } from '@sfl/schemas';

import { friendlyDay, friendlyNumber, isFriendly } from './game-kind.js';

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const SATURDAY = 6;

/** The first season with statistics (S11). */
export const FIRST_SEASON = 2011;

export type SeasonCalendarMismatch =
  'not-saturday' | 'saturday' | 'season' | 'number';

const startOfUtcDay = (date: Date) =>
  Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

/** The Saturday that starts the season: the first one from 1 December of the year before on. */
export function seasonStart(season: number): Date {
  const firstOfDecember = Date.UTC(season - 1, 11, 1);
  const weekday = new Date(firstOfDecember).getUTCDay();
  const daysToSaturday = (SATURDAY - weekday + 7) % 7;
  return new Date(firstOfDecember + daysToSaturday * DAY_MS);
}

/** The season a day belongs to; the days between 1 December and the first Saturday are still the old one. */
export function seasonOf(date: Date): number {
  const day = startOfUtcDay(date);
  const year = date.getUTCFullYear();
  return day >= seasonStart(year + 1).getTime() ? year + 1 : year;
}

/** `S26/27` for the season 2027: both years it spans (owner 2026-12-18). */
export function seasonLabel(season: number): string {
  const yy = (year: number) => String(year % 100).padStart(2, '0');
  return `S${yy(season - 1)}/${yy(season)}`;
}

/** Number of the game (week of the season, from 1) of the Saturday the date falls in. */
export function gameWeek(date: Date): number {
  const start = seasonStart(seasonOf(date)).getTime();
  return Math.floor((startOfUtcDay(date) - start) / WEEK_MS) + 1;
}

/** 52 or 53: the number of Saturdays of the season. */
export function weeksInSeason(season: number): number {
  return Math.round(
    (seasonStart(season + 1).getTime() - seasonStart(season).getTime()) /
      WEEK_MS,
  );
}

/** Every Saturday of the season, game 1 first. */
export function saturdaysOfSeason(season: number): Date[] {
  const start = seasonStart(season).getTime();
  return Array.from(
    { length: weeksInSeason(season) },
    (_, i) => new Date(start + i * WEEK_MS),
  );
}

/** The league plays on Saturdays only. */
export function isGameDay(date: Date): boolean {
  return date.getUTCDay() === SATURDAY;
}

/**
 * Whether `season` and `number` of a game follow from its date; says what is wrong first. A
 * friendly game is played on any day but a Saturday, that is the day of the league (S10.231), and its
 * number is the day (S10.227).
 */
export function matchesSeasonCalendar(game: {
  kind?: GameKind | null;
  playedAt: Date;
  season: number;
  number: number;
}): { ok: true } | { ok: false; reason: SeasonCalendarMismatch } {
  const friendly = isFriendly(game);
  if (friendly && isGameDay(game.playedAt))
    return { ok: false, reason: 'saturday' };
  if (!friendly && !isGameDay(game.playedAt))
    return { ok: false, reason: 'not-saturday' };
  if (seasonOf(game.playedAt) !== game.season)
    return { ok: false, reason: 'season' };
  const number = friendly
    ? friendlyNumber(game.playedAt)
    : gameWeek(game.playedAt);
  if (number !== game.number) return { ok: false, reason: 'number' };
  return { ok: true };
}

/**
 * Where a game stands among the Saturdays of its season: a game of the league at its number, a
 * friendly one between two of them by its day, on a Saturday right after the game of the league
 * (S10.228). To sort by, not to show.
 */
export function placeInSeason(number: number): number {
  const day = friendlyDay(number);
  if (!day) return number;
  const date = new Date(`${day}T00:00:00.000Z`);
  const start = seasonStart(seasonOf(date)).getTime();
  return (date.getTime() - start) / WEEK_MS + 1 + 0.01;
}
