import { format, isValid, parseISO } from 'date-fns';

/**
 * The only place that writes dates as text (S10.175): the day in digits, the month in words, the
 * year in digits, "25 December 2026". The other languages of the interface (S10.15) come here.
 */
export type DateValue = Date | string | number | null | undefined;

const DAY = 'd MMMM yyyy';

/** Nothing, or a value that is not a date, is an empty text. "2026-12-25" is a day, not a UTC moment. */
function text(value: DateValue, pattern: string): string {
  if (value === null || value === undefined) return '';
  const date = typeof value === 'string' ? parseISO(value) : new Date(value);
  return isValid(date) ? format(date, pattern) : '';
}

/** "25 December 2026" */
export const dayText = (value: DateValue): string => text(value, DAY);

/** "Friday, 25 December 2026" */
export const weekdayText = (value: DateValue): string =>
  text(value, `EEEE, ${DAY}`);

/** "25 December 2026, 14:05" */
export const dateTimeText = (value: DateValue): string =>
  text(value, `${DAY}, HH:mm`);

/** "14:05" */
export const timeText = (value: DateValue): string => text(value, 'HH:mm');

/** "December 2026": the title of a month of a calendar. */
export const monthTitle = (value: DateValue): string =>
  text(value, 'MMMM yyyy');

/** "2024-04" is "April 2024", a whole date is its day. */
export const monthText = (iso: string): string =>
  /^\d{4}-\d{2}$/.test(iso) ? monthTitle(iso) : dayText(iso);

/** The name of a month, 0 is January. */
export const monthName = (month: number): string =>
  format(new Date(2026, month, 1), 'MMMM');

/** The UTC day of a moment as the same day of the local calendar: the league counts days in UTC. */
export function utcDay(value: Date | string): Date {
  const d = new Date(value);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}
