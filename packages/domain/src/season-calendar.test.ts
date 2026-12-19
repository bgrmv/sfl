import { describe, expect, it } from 'vitest';
import {
  FIRST_SEASON,
  gameWeek,
  isGameDay,
  matchesSeasonCalendar,
  saturdaysOfSeason,
  seasonLabel,
  seasonOf,
  seasonStart,
  weeksInSeason,
} from './season-calendar.js';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

describe('season start', () => {
  it('is the first Saturday from 1 December of the year before the season name', () => {
    expect(iso(seasonStart(2027))).toBe('2026-12-05');
    expect(iso(seasonStart(2026))).toBe('2025-12-06');
    expect(iso(seasonStart(2011))).toBe('2010-12-04');
  });

  it('starts on 1 December itself when it is a Saturday (owner 2026-12-19)', () => {
    // 1 December 2018 and 2029 are Saturdays: game 1 of S18/19 and S29/30
    expect(iso(seasonStart(2019))).toBe('2018-12-01');
    expect(iso(seasonStart(2030))).toBe('2029-12-01');
    expect(seasonOf(day('2018-12-01'))).toBe(2019);
    expect(gameWeek(day('2018-12-01'))).toBe(1);
    // The season before ends on the last Saturday before it
    expect(iso(saturdaysOfSeason(2018).at(-1)!)).toBe('2018-11-24');
    expect(seasonOf(day('2018-11-30'))).toBe(2018);
  });

  it('is always a Saturday', () => {
    for (let s = FIRST_SEASON; s <= 2060; s++) {
      expect(seasonStart(s).getUTCDay()).toBe(6);
    }
  });
});

describe('seasonOf', () => {
  it('puts a November Saturday into the running season and 5 December 2026 into the next', () => {
    expect(seasonOf(day('2026-11-21'))).toBe(2026);
    expect(seasonOf(day('2026-11-28'))).toBe(2026);
    expect(seasonOf(day('2026-12-05'))).toBe(2027);
  });

  it('keeps the days between 1 December and the first Saturday in the old season', () => {
    expect(seasonOf(day('2026-12-01'))).toBe(2026);
    expect(seasonOf(day('2026-12-04'))).toBe(2026);
  });

  it('crosses New Year inside one season', () => {
    expect(seasonOf(day('2026-12-26'))).toBe(2027);
    expect(seasonOf(day('2027-01-02'))).toBe(2027);
  });

  it('labels the season by both of its years: S26/27 (owner 2026-12-18)', () => {
    expect(seasonLabel(2027)).toBe('S26/27');
    expect(seasonLabel(2011)).toBe('S10/11');
    expect(seasonLabel(2010)).toBe('S09/10');
    expect(seasonLabel(2100)).toBe('S99/00');
  });
});

describe('gameWeek', () => {
  it('numbers the first Saturday of the season 1', () => {
    expect(gameWeek(day('2026-12-05'))).toBe(1);
    expect(gameWeek(day('2025-12-06'))).toBe(1);
  });

  it('counts a Saturday every week, across New Year', () => {
    expect(gameWeek(day('2026-12-12'))).toBe(2);
    expect(gameWeek(day('2027-01-02'))).toBe(5);
    expect(gameWeek(day('2026-11-21'))).toBe(51);
  });

  it('the last Saturday of the season is 52 or 53', () => {
    expect(gameWeek(day('2026-11-28'))).toBe(52);
    // S24 has 53 games: 2 December 2023 .. 30 November 2024
    expect(gameWeek(day('2024-11-30'))).toBe(53);
    expect(gameWeek(day('2024-11-30'))).toBe(weeksInSeason(2024));
  });

  it('ignores the time of day', () => {
    expect(gameWeek(new Date('2026-12-05T21:30:00.000Z'))).toBe(1);
  });
});

describe('weeksInSeason', () => {
  it('is 52 or 53 and equals the number of Saturdays of the season', () => {
    for (let s = FIRST_SEASON; s <= 2060; s++) {
      const n = weeksInSeason(s);
      expect([52, 53]).toContain(n);
      expect(saturdaysOfSeason(s)).toHaveLength(n);
    }
  });

  it('knows the seasons with 53 games', () => {
    // A season that starts on 1 December gets the 53rd Saturday; the one before loses it
    expect(weeksInSeason(2012)).toBe(52);
    expect(weeksInSeason(2013)).toBe(53);
    expect(weeksInSeason(2018)).toBe(52);
    expect(weeksInSeason(2019)).toBe(53);
    expect(weeksInSeason(2024)).toBe(53);
    expect(weeksInSeason(2026)).toBe(52);
    expect(weeksInSeason(2027)).toBe(52);
  });
});

describe('saturdaysOfSeason', () => {
  it('lists every Saturday from the start to the day before the next season', () => {
    const list = saturdaysOfSeason(2027);
    expect(iso(list[0])).toBe('2026-12-05');
    expect(iso(list[list.length - 1])).toBe('2027-11-27');
    list.forEach((d, i) => expect(gameWeek(d)).toBe(i + 1));
  });
});

describe('isGameDay', () => {
  it('is true only for a Saturday', () => {
    expect(isGameDay(day('2026-11-21'))).toBe(true);
    expect(isGameDay(day('2026-11-22'))).toBe(false);
    expect(isGameDay(day('2026-11-20'))).toBe(false);
  });
});

describe('matchesSeasonCalendar', () => {
  it('accepts a game whose season and number follow from its date', () => {
    expect(
      matchesSeasonCalendar({
        playedAt: day('2026-11-21'),
        season: 2026,
        number: 51,
      }),
    ).toEqual({ ok: true });
  });

  it('says what is wrong: not a Saturday, wrong season, wrong number', () => {
    const base = { playedAt: day('2026-11-21'), season: 2026, number: 51 };
    expect(
      matchesSeasonCalendar({ ...base, playedAt: day('2026-11-22') }),
    ).toEqual({ ok: false, reason: 'not-saturday' });
    expect(matchesSeasonCalendar({ ...base, season: 2027 })).toEqual({
      ok: false,
      reason: 'season',
    });
    expect(matchesSeasonCalendar({ ...base, number: 50 })).toEqual({
      ok: false,
      reason: 'number',
    });
  });
});
