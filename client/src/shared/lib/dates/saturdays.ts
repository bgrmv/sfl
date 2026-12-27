import {
  addDays,
  endOfMonth,
  getDay,
  getDaysInMonth,
  isSameDay,
  startOfMonth,
} from 'date-fns';
import { LEAGUE_TEXTS } from '../../i18n/league';
import { dayText } from './index';

/** The league plays every Saturday (GLOSSARY); there is no separate schedule. */
export const nextSaturday = (from: Date): Date => {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const ahead = (6 - getDay(d) + 7) % 7;
  return addDays(d, ahead);
};

/** When an empty block may fill up: the league plays on Saturdays (S10.167). */
export const nextSaturdayText = (today: Date): string =>
  LEAGUE_TEXTS().nextSaturday(dayText(nextSaturday(today)));

export interface MonthCell {
  d: number | null;
  kind?: 'played' | 'next' | 'planned' | 'skipped';
  today?: boolean;
}

/**
 * Cells of a month grid, Monday first. Saturdays are `played` (a game exists),
 * `skipped` (a week without a game), `next` (the next Saturday with one), or `planned` (a later one).
 */
export function monthCells(
  year: number,
  month: number,
  played: readonly Date[],
  today: Date,
  skipped: readonly Date[] = [],
): MonthCell[] {
  const first = startOfMonth(new Date(year, month, 1));
  const lead = (getDay(first) + 6) % 7;
  const isSkipped = (day: Date) => skipped.some(s => isSameDay(s, day));
  let next = nextSaturday(today);
  while (isSkipped(next)) next = addDays(next, 7);
  const cells: MonthCell[] = Array.from({ length: lead }, () => ({ d: null }));
  for (let day = 1; day <= getDaysInMonth(first); day++) {
    const date = new Date(year, month, day);
    const isSat = getDay(date) === 6;
    const kind = !isSat
      ? undefined
      : played.some(p => isSameDay(p, date))
        ? ('played' as const)
        : isSkipped(date)
          ? ('skipped' as const)
          : isSameDay(date, next)
            ? ('next' as const)
            : date > today
              ? ('planned' as const)
              : undefined;
    cells.push({ d: day, kind, today: isSameDay(date, today) });
  }
  while (cells.length % 7) {
    cells.push({ d: null });
  }
  return cells;
}

/** Days, hours and minutes to a moment; zero when it has passed. */
export function countdown(to: Date, now: Date) {
  const ms = Math.max(0, to.getTime() - now.getTime());
  const min = Math.floor(ms / 60000);
  return {
    days: Math.floor(min / 1440),
    hours: Math.floor((min % 1440) / 60),
    minutes: min % 60,
  };
}

export const monthEnd = endOfMonth;
