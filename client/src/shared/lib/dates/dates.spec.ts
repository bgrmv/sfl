import { afterEach, describe, expect, it } from 'vitest';
import { showLanguage } from '@shared/i18n/language';
import {
  dateTimeText,
  dayText,
  monthName,
  monthText,
  monthTitle,
  timeText,
  utcDay,
  weekdayText,
} from './index';

describe('dates as text: the day in digits, the month in words, the year in digits (S10.175)', () => {
  const at = new Date(2026, 11, 5, 9, 7);

  it('a day, a day with its weekday and a day with the time', () => {
    expect(dayText(at)).toBe('5 December 2026');
    expect(weekdayText(at)).toBe('Saturday, 5 December 2026');
    expect(dateTimeText(at)).toBe('5 December 2026, 09:07');
    expect(timeText(at)).toBe('09:07');
  });

  it('a month: its name and the title of a calendar', () => {
    expect(monthName(4)).toBe('May');
    expect(monthTitle(at)).toBe('December 2026');
  });

  it('a date without a time is a day of the calendar in every time zone', () => {
    expect(dayText('2026-12-05')).toBe('5 December 2026');
    expect(monthText('2024-04')).toBe('April 2024');
    expect(monthText('2026-11-13')).toBe('13 November 2026');
  });

  it('UTC midnight keeps its day', () => {
    expect(dayText(utcDay(new Date('2027-11-27T00:00:00Z')))).toBe(
      '27 November 2027',
    );
    expect(dayText(utcDay('2027-11-27T23:30:00Z'))).toBe('27 November 2027');
  });

  it('nothing, or a value that is not a date, gives an empty text', () => {
    expect(dayText(null)).toBe('');
    expect(dayText(undefined)).toBe('');
    expect(dayText('no date')).toBe('');
    expect(dateTimeText('')).toBe('');
  });
});

describe('dates in the language of the page (S10.202)', () => {
  const at = new Date(2026, 11, 25, 9, 7);
  afterEach(() => showLanguage('en'));

  it('Russian: the month in the genitive beside the day, no «г.»', () => {
    showLanguage('ru');
    expect(dayText(at)).toBe('25 декабря 2026');
    expect(weekdayText(at)).toBe('Пятница, 25 декабря 2026');
    expect(dateTimeText(at)).toBe('25 декабря 2026, 09:07');
    expect(monthTitle(at)).toBe('Декабрь 2026');
    expect(monthName(4)).toBe('Май');
  });

  it('Latvian: the year first', () => {
    showLanguage('lv');
    expect(dayText(at)).toBe('2026. gada 25. decembris');
    expect(weekdayText(at)).toBe('Piektdiena, 2026. gada 25. decembris');
    expect(dateTimeText(at)).toBe('2026. gada 25. decembris, 09:07');
    expect(monthTitle(at)).toBe('2026. gada decembris');
    expect(monthName(4)).toBe('Maijs');
    expect(dayText(null)).toBe('');
  });
});
