import { describe, expect, it } from 'vitest';
import { Attention, daysBefore, leagueDay } from './visits';

const MINUTE = 60_000;

describe('leagueDay: the day of a visit by the clock of the league (S9.4)', () => {
  it('starts at midnight in Riga, in winter and in summer', () => {
    const day = (at: string) => leagueDay(new Date(at)).toISOString();
    expect(day('2026-12-28T21:59:59Z')).toBe('2026-12-28T00:00:00.000Z');
    expect(day('2026-12-28T22:00:00Z')).toBe('2026-12-29T00:00:00.000Z');
    expect(day('2026-07-01T20:59:59Z')).toBe('2026-07-01T00:00:00.000Z');
    expect(day('2026-07-01T21:00:00Z')).toBe('2026-07-02T00:00:00.000Z');
  });

  it('counts whole days back', () => {
    expect(daysBefore(leagueDay(new Date('2027-01-02T12:00:00Z')), 6)).toEqual(
      new Date('2026-12-27T00:00:00Z'),
    );
  });
});

describe('Attention: how long a person really looks at a section (S9.4)', () => {
  it('counts the time between the actions of the person', () => {
    const a = new Attention();
    a.touch(0);
    a.touch(20_000);
    expect(a.take(50_000)).toBe(50);
  });

  it('a page left alone counts for a minute after the last action, not for the whole evening', () => {
    const a = new Attention();
    a.touch(0);
    a.touch(10_000);
    a.touch(180 * MINUTE);
    expect(a.take(180 * MINUTE)).toBe(70);
  });

  it('a hidden tab counts nothing', () => {
    const a = new Attention();
    a.touch(0);
    a.pause(5_000);
    a.touch(45_000);
    expect(a.take(50_000)).toBe(10);
  });

  it('what was taken is not counted twice, a part of a second is kept', () => {
    const a = new Attention();
    a.touch(0);
    expect(a.take(1_600)).toBe(1);
    expect(a.take(2_000)).toBe(1);
    expect(a.take(2_000)).toBe(0);
  });

  it('before the first action there is nothing', () => {
    expect(new Attention().take(9_000)).toBe(0);
  });
});
