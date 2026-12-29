import { describe, expect, it } from 'vitest';
import { barsOf, durationText } from './visits';

describe('The numbers of the page Visits (S9.4)', () => {
  it('writes the time in two units at most', () => {
    expect([0, 45, 59.6, 125, 3600, 11_400].map(durationText)).toEqual([
      '0 s',
      '45 s',
      '1 min',
      '2 min 5 s',
      '1 h',
      '3 h 10 min',
    ]);
  });

  const days = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
      opens: 1,
    }));

  it('a bar is a day; a year goes by weeks, the last one whole', () => {
    expect(barsOf(days(7))[0]).toEqual({ when: '1 January 2026', opens: 1 });

    const year = barsOf(days(365));
    expect(year).toHaveLength(53);
    expect(year[0]).toEqual({
      when: '1 January 2026 – 1 January 2026',
      opens: 1,
    });
    expect(year.at(-1)).toEqual({
      when: '25 December 2026 – 31 December 2026',
      opens: 7,
    });
  });
});
