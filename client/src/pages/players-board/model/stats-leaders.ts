import type { RankingRow } from '@entities/player';

/** The first three rows of the table; none while nobody has a point. */
export const podium = (rows: readonly RankingRow[]): RankingRow[] =>
  rows.filter(r => r.pts > 0).slice(0, 3);

/** Who shares the last place of the podium and did not fit on it: nobody is lost silently. */
export function sharingLast(rows: readonly RankingRow[]): string[] {
  const top = podium(rows);
  const last = top.at(-1);
  return rows
    .slice(top.length)
    .filter(r => last && r.rank === last.rank)
    .map(r => r.name);
}

const NUMBERS = [
  { key: 'goals', label: 'Goals' },
  { key: 'assists', label: 'Assists' },
  { key: 'pm', label: 'Best +/−' },
  { key: 'mvp', label: 'MVP' },
] as const;

export interface Best {
  key: (typeof NUMBERS)[number]['key'];
  label: string;
  row: RankingRow;
  value: number;
  /** How many more players have the same number. */
  others: number;
}

/**
 * The best player by each number, among the rows of the table. Equal numbers: fewer games
 * first, then the higher place. A number nobody has above zero has no best.
 */
export function bestOf(rows: readonly RankingRow[]): Best[] {
  return NUMBERS.flatMap(({ key, label }) => {
    const value = Math.max(0, ...rows.map(r => r[key]));
    if (!value) return [];
    const equal = rows
      .filter(r => r[key] === value)
      .sort((a, b) => a.days - b.days || a.rank - b.rank);
    return [{ key, label, row: equal[0], value, others: equal.length - 1 }];
  });
}
