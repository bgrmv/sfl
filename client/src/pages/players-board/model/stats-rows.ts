import { byName } from '@shared/i18n';
import { matchesPosition, withPlaces, type RankingRow } from '@entities/player';
import { placeShifts, type PlaceShift, type ShiftRow } from '@sfl/domain';
import { effectiveMin, effectiveRole, type StatsQuery } from './stats-query';

/** Numbers of a row that per game divides by the games. */
const PER_GAME: readonly (keyof RankingRow)[] = [
  'goals',
  'foot',
  'head',
  'pen',
  'assists',
  'og',
  'pm',
  'lr',
  'mvp',
  'pts',
];

/** The main position of the row against the filter of the wizard: a role, a code, `None`. */
const matchesMain = (r: RankingRow, filter: string | null) =>
  !filter ||
  matchesPosition({ position: r.role, positionDetail: r.side }, filter);

const round2 = (n: number) => Math.round(n * 100) / 100;

function perGame(row: RankingRow): RankingRow {
  const out = { ...row } as Record<string, unknown>;
  for (const key of PER_GAME)
    out[key] = row.days ? round2((row[key] as number) / row.days) : 0;
  return out as unknown as RankingRow;
}

/**
 * The rows of the table (docs/specs/statistics.md): who counts (the threshold of games, the
 * activity, the captains, the role), per game, the place among them (by points, equal points
 * share it; goals, then name order the rows), then the search, which keeps the place.
 */
export function statsRows(
  rows: readonly RankingRow[],
  q: StatsQuery,
): RankingRow[] {
  const role = effectiveRole(q);
  const min = effectiveMin(q);
  const text = q.q.toLowerCase();
  const counted = rows
    .filter(
      r =>
        r.days >= min &&
        matchesMain(r, role) &&
        (!q.active || r.active) &&
        (!q.captains || r.isCaptain),
    )
    .map(r => (q.values === 'game' ? perGame(r) : r))
    .sort(
      (a, b) => b.pts - a.pts || b.goals - a.goals || byName(a.name, b.name),
    );
  return withPlaces(counted).filter(
    r =>
      !text ||
      r.name.toLowerCase().includes(text) ||
      r.nickname.toLowerCase().includes(text) ||
      String(r.no) === text,
  );
}

/**
 * The trend of every ranked player: the place against the same range without its last game,
 * both by `statsRows` with the same filters; the search keeps the places, so it is left out.
 * `null` before: one game, no trend.
 */
export function placeTrends(
  now: readonly RankingRow[],
  before: readonly RankingRow[] | null,
  q: StatsQuery,
): Map<string, PlaceShift> {
  const all = { ...q, q: '' };
  const table = (rows: readonly RankingRow[]) =>
    shiftRows(statsRows(rows, all));
  return placeShifts(table(now), before && table(before));
}

/** The rows of a table as the rule of the shift reads them. */
const shiftRows = (rows: readonly RankingRow[]): ShiftRow[] =>
  rows.map(r => ({ id: r.id, points: r.pts }));
