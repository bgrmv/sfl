import { matchesPosition, type RankingRow } from '@entities/player';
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
  matchesPosition(
    { position: r.role, positionDetail: r.side },
    filter === 'None' ? 'none' : filter,
  );

const round2 = (n: number) => Math.round(n * 100) / 100;

function perGame(row: RankingRow): RankingRow {
  const out = { ...row } as Record<string, unknown>;
  for (const key of PER_GAME)
    out[key] = row.days ? round2((row[key] as number) / row.days) : 0;
  return out as unknown as RankingRow;
}

/**
 * The rows of the table (docs/specs/statistics.md): who counts (the threshold of games, the
 * activity, the captains, the role), per game, the place among them (points, then goals,
 * then name), then the search, which keeps the place: the places run 1…N without gaps.
 */
export function statsRows(
  rows: readonly RankingRow[],
  q: StatsQuery,
): RankingRow[] {
  const role = effectiveRole(q);
  const min = effectiveMin(q);
  const text = q.q.toLowerCase();
  return rows
    .filter(
      r =>
        r.days >= min &&
        matchesMain(r, role) &&
        (!q.active || r.active) &&
        (!q.captains || r.isCaptain),
    )
    .map(r => (q.values === 'game' ? perGame(r) : r))
    .sort(
      (a, b) =>
        b.pts - a.pts || b.goals - a.goals || a.name.localeCompare(b.name),
    )
    .map((r, i) => ({ ...r, rank: i + 1 }))
    .filter(
      r =>
        !text ||
        r.name.toLowerCase().includes(text) ||
        r.person.toLowerCase().includes(text) ||
        String(r.no) === text,
    );
}

/** The move of the place since the previous game: up is positive; `new`: no place before. */
export type Trend = number | 'new';

/**
 * The trend of every ranked player: the place in the same range without its last game
 * minus the place now, both by `statsRows` with the same filters; the search keeps the
 * places, so it is left out. `null` before: one game, no trend.
 */
export function placeTrends(
  now: readonly RankingRow[],
  before: readonly RankingRow[] | null,
  q: StatsQuery,
): Map<string, Trend> {
  if (!before) return new Map();
  const all = { ...q, q: '' };
  const places = new Map(statsRows(before, all).map(r => [r.id, r.rank]));
  return new Map(
    statsRows(now, all).map(r => {
      const was = places.get(r.id);
      return [r.id, was === undefined ? 'new' : was - r.rank];
    }),
  );
}
