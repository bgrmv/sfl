import { describe, expect, it } from 'vitest';
import { FIRST_SEASON, weeksInSeason } from './season-calendar.js';
import { countMissing, missingGames } from './missing-games.js';

const day = (iso: string) => new Date(`${iso}T12:00:00.000Z`);

describe('missingGames', () => {
  it('a past Saturday without a saved game is missing, one with a game is not', () => {
    // S27 starts on 5 Dec 2026; on 20 Dec its games 1, 2, 3 are in the past (5, 12, 19 Dec)
    const result = missingGames(
      [
        { season: 2027, number: 1 },
        { season: 2027, number: 3 },
      ],
      day('2026-12-20'),
    );
    expect(result.find(s => s.season === 2027)?.numbers).toEqual([2]);
  });

  it('today and the future are not missing yet: the game may still be played', () => {
    const today = missingGames([], day('2026-12-12'));
    // 12 Dec is a Saturday and today: only game 1 (5 Dec) is behind
    expect(today.find(s => s.season === 2027)?.numbers).toEqual([1]);
  });

  it('every season from the first one is counted, a closed one fully, whatever has a game', () => {
    const result = missingGames([{ season: 2024, number: 1 }], day('2026-12-20'));
    expect(result[0].season).toBe(FIRST_SEASON);
    expect(result[0].numbers).toHaveLength(weeksInSeason(FIRST_SEASON));
    const s2024 = result.find(s => s.season === 2024)!;
    expect(s2024.numbers).not.toContain(1);
    expect(s2024.numbers).toHaveLength(weeksInSeason(2024) - 1);
    expect(result.at(-1)?.season).toBe(2027);
  });

  it('a season with nothing missing is left out', () => {
    const all = Array.from({ length: weeksInSeason(2025) }, (_, i) => ({
      season: 2025,
      number: i + 1,
    }));
    const result = missingGames(all, day('2026-12-20'));
    expect(result.some(s => s.season === 2025)).toBe(false);
  });

  it('countMissing adds the numbers of all the seasons', () => {
    expect(
      countMissing([
        { season: 2020, numbers: [1, 2] },
        { season: 2021, numbers: [5] },
      ]),
    ).toBe(3);
  });
});
