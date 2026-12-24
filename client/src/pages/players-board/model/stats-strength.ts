import type { RankingRow } from '@entities/player';
import { leagueMean, playerStrength } from '@sfl/domain';

/** A row of STATS with the strength of the period and of the career (S10.152). */
export interface StrengthRow extends RankingRow {
  str: number | null;
  strC: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The strength of every row (GLOSSARY: Сила игрока): the same formula as the forecast, the
 * league mean taken over the same rows. Already per game: Per game does not divide it again.
 */
export function strengths(rows: readonly RankingRow[]): Map<string, number> {
  const mean = leagueMean(rows.map(r => r.strengthForm));
  return new Map(
    rows.map(r => [r.id, round2(playerStrength(r.strengthForm, mean))]),
  );
}

export function withStrength(
  rows: readonly RankingRow[],
  period: ReadonlyMap<string, number> | null,
  career: ReadonlyMap<string, number> | null,
): StrengthRow[] {
  return rows.map(r => ({
    ...r,
    str: period?.get(r.id) ?? null,
    strC: career?.get(r.id) ?? null,
  }));
}
