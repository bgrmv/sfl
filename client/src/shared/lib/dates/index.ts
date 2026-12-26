import { format, isValid, parseISO } from 'date-fns';
import { language, type Language } from '../../i18n/language';

/**
 * The only place that writes dates as text (S10.175): the day in digits, the month in words, the
 * year in digits, in the language of the page (S10.202): "25 December 2026", «25 декабря 2026»,
 * "2026. gada 25. decembris".
 */
export type DateValue = Date | string | number | null | undefined;

type Kind = 'day' | 'weekday' | 'month' | 'monthName';

const PATTERNS: Record<Kind, string> = {
  day: 'd MMMM yyyy',
  weekday: 'EEEE, d MMMM yyyy',
  month: 'MMMM yyyy',
  monthName: 'MMMM',
};

const DAY = { day: 'numeric', month: 'long', year: 'numeric' } as const;
/** Intl puts the parts in the order and the case of the language */
const OPTIONS: Record<Kind, Intl.DateTimeFormatOptions> = {
  day: DAY,
  weekday: { weekday: 'long', ...DAY },
  month: { month: 'long', year: 'numeric' },
  monthName: { month: 'long' },
};

const formats = new Map<string, Intl.DateTimeFormat>();

function byIntl(date: Date, kind: Kind, now: Language): string {
  const key = `${now} ${kind}`;
  let writer = formats.get(key);
  if (!writer) {
    writer = new Intl.DateTimeFormat(now, OPTIONS[kind]);
    formats.set(key, writer);
  }
  // «25 декабря 2026 г.» goes without «г.», and "2026. g. decembris" has its word in full
  const text = writer
    .format(date)
    .replace(/\s*г\.$/, '')
    .replace(' g. ', ' gada ');
  // A weekday and a month start a line or a heading, as in English
  return kind === 'day' ? text : text.charAt(0).toUpperCase() + text.slice(1);
}

/** Nothing, or a value that is not a date, is an empty text. "2026-12-25" is a day, not a UTC moment. */
function dateOf(value: DateValue): Date | null {
  if (value === null || value === undefined) return null;
  const date = typeof value === 'string' ? parseISO(value) : new Date(value);
  return isValid(date) ? date : null;
}

function text(value: DateValue, kind: Kind): string {
  const date = dateOf(value);
  if (!date) return '';
  const now = language();
  return now === 'en' ? format(date, PATTERNS[kind]) : byIntl(date, kind, now);
}

/** "25 December 2026" */
export const dayText = (value: DateValue): string => text(value, 'day');

/** "Friday, 25 December 2026" */
export const weekdayText = (value: DateValue): string => text(value, 'weekday');

/** "14:05", in every language */
export function timeText(value: DateValue): string {
  const date = dateOf(value);
  return date ? format(date, 'HH:mm') : '';
}

/** "25 December 2026, 14:05" */
export const dateTimeText = (value: DateValue): string =>
  dateOf(value) ? `${dayText(value)}, ${timeText(value)}` : '';

/** "December 2026": the title of a month of a calendar. */
export const monthTitle = (value: DateValue): string => text(value, 'month');

/** "2024-04" is "April 2024", a whole date is its day. */
export const monthText = (iso: string): string =>
  /^\d{4}-\d{2}$/.test(iso) ? monthTitle(iso) : dayText(iso);

/** The name of a month, 0 is January. */
export const monthName = (month: number): string =>
  text(new Date(2026, month, 1), 'monthName');

/** The UTC day of a moment as the same day of the local calendar: the league counts days in UTC. */
export function utcDay(value: Date | string): Date {
  const d = new Date(value);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}
