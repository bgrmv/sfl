import {
  FIRST_SEASON,
  saturdaysOfSeason,
  seasonOf,
} from './season-calendar.js';

/** The weeks of one season that have no game yet, though the Saturday has passed. */
export interface MissingSeason {
  season: number;
  numbers: number[];
}

const startOfUtcDay = (date: Date) =>
  Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

/**
 * Saturdays before today that wait for their game, season by season from the first season of
 * the league, `FIRST_SEASON` (GLOSSARY.md: «Номер матча»). A saved game of any status accounts for its week, a skipped
 * week too. Today and the future are not missing yet.
 */
export function missingGames(
  saved: readonly { season: number; number: number }[],
  today: Date,
): MissingSeason[] {
  const bySeason = new Map<number, Set<number>>();
  for (const g of saved) {
    const set = bySeason.get(g.season) ?? new Set<number>();
    set.add(g.number);
    bySeason.set(g.season, set);
  }
  const limit = startOfUtcDay(today);
  const out: MissingSeason[] = [];
  for (let season = FIRST_SEASON; season <= seasonOf(today); season++) {
    const have = bySeason.get(season);
    const numbers = saturdaysOfSeason(season)
      .map((saturday, i) => ({ number: i + 1, at: saturday.getTime() }))
      .filter(w => w.at < limit && !have?.has(w.number))
      .map(w => w.number);
    if (numbers.length) out.push({ season, numbers });
  }
  return out;
}

export function countMissing(seasons: readonly MissingSeason[]): number {
  return seasons.reduce((sum, s) => sum + s.numbers.length, 0);
}
