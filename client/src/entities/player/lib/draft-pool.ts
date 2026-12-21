import { positionCode } from '@sfl/schemas';
import { METRICS, type MetricKey } from '@shared/config/metric-catalog';
import type { StatChip } from '@shared/ui/kit';
import {
  ALL_TIME,
  ratingOf,
  seasonMetadata,
  signed,
  type PlayerLike,
  type RatingSystem,
  type SeasonKey,
} from './player-stats';

/** Active are the players with a game in the last six months (GLOSSARY: Active player). */
export type DraftStatus = 'active' | 'rare' | 'any';

export interface DraftStats {
  goals: number;
  assists: number;
  /** Plus-minus and the last result in the chosen scoring system. */
  pm: number;
  lr: number;
}

export interface DraftRow {
  id: string;
  nickname: string;
  number: number | null;
  /** The position the player prefers (his profile), null when unknown. */
  position: string | null;
  /** The direction inside the role (SEA, CENTER...) the player prefers, null when unknown. */
  positionDetail: string | null;
  active: boolean;
  /** Games and points of the season in the chosen system; 0 without games. */
  games: number;
  points: number;
  /** Points of the whole career in the chosen system: the order of a season with no games yet. */
  careerPoints: number;
  stats: DraftStats | null;
}

export interface DraftPoolConfig {
  active: ReadonlySet<string>;
  system: RatingSystem;
  season: SeasonKey;
  status: DraftStatus;
  query: string;
  /** A preferred role or direction (`DEF`, `LB`), `none` for the players without a role; all when left out. */
  position?: string;
  sort?: 'name' | 'points';
}

/**
 * Players for the draft: searched by nickname, narrowed by "is active / is not active" and
 * with the numbers of the season next to the name. Without any history nobody is rare, so
 * nobody is hidden.
 */
export function draftPool(
  players: readonly PlayerLike[],
  { active, system, season, status, query, position, sort }: DraftPoolConfig,
): DraftRow[] {
  const q = query.trim().toLocaleLowerCase();
  const byNumber = /^\d+$/.test(q);
  const hasHistory = active.size > 0;
  return players
    .map(p => {
      const m = seasonMetadata(p, season);
      const rating = m && m.totalGames > 0 ? ratingOf(m, system) : null;
      const career = seasonMetadata(p, ALL_TIME);
      const pref = (p as { position?: string | null }).position ?? null;
      const prefDetail =
        (p as { positionDetail?: string | null }).positionDetail ?? null;
      return {
        id: p.id,
        nickname: p.nickname,
        number: p.number ?? null,
        position: pref,
        positionDetail: prefDetail,
        active: !hasHistory || active.has(p.id),
        games: rating ? m!.totalGames : 0,
        points: rating?.totalPoints ?? 0,
        careerPoints: career ? ratingOf(career, system).totalPoints : 0,
        stats:
          m && rating
            ? {
                goals: m.totalGoals,
                assists: m.totalAssists,
                pm: rating.plusMinus,
                lr: rating.lastResult,
              }
            : null,
      };
    })
    .filter(
      r =>
        (status === 'any' || (status === 'active') === r.active) &&
        matchesPosition(r, position) &&
        (!q ||
          (byNumber
            ? String(r.number ?? '').startsWith(q)
            : r.nickname.toLocaleLowerCase().includes(q))),
    )
    .sort((a, b) =>
      sort === 'points'
        ? b.points - a.points ||
          b.careerPoints - a.careerPoints ||
          a.nickname.localeCompare(b.nickname)
        : a.nickname.localeCompare(b.nickname),
    );
}

/** A preferred role or code (`DEF`, `DS`), `none` for no role; everybody when left out. */
export function matchesPosition(
  row: Pick<DraftRow, 'position' | 'positionDetail'>,
  position?: string,
): boolean {
  if (!position) return true;
  if (position === 'none') return !row.position;
  return (
    row.position === position ||
    positionCode(row.position, row.positionDetail) === position
  );
}

/**
 * How many players each chip of the position filter would leave (S10.113): `All`, every role,
 * every code of a role with a side (`DS`), `None` for the players without a role. Keys with
 * nobody are left out.
 */
export function positionCounts(
  rows: readonly Pick<DraftRow, 'position' | 'positionDetail'>[],
): Record<string, number> {
  const counts: Record<string, number> = { All: rows.length };
  const add = (key: string) => (counts[key] = (counts[key] ?? 0) + 1);
  for (const r of rows) {
    if (!r.position) {
      add('None');
      continue;
    }
    add(r.position);
    const code = positionCode(r.position, r.positionDetail);
    if (code && code !== r.position) add(code);
  }
  return counts;
}

/** `goals/assists/±/balance`; a player without a game this season has a dash. */
export function draftStatLine(stats: DraftStats | null): string {
  return stats
    ? `${stats.goals}/${stats.assists}/${signed(stats.pm)}/${signed(stats.lr)}`
    : '—';
}

/**
 * The season of a player as chips (S10.127): games, points, goals, assists, ± and balance, each
 * with the icon and the name of its metric; none without a game this season.
 */
export function draftStatChips(
  row: Pick<DraftRow, 'games' | 'points' | 'stats'>,
): StatChip[] {
  const { stats } = row;
  if (!row.games || !stats) return [];
  const chip = (key: MetricKey, value: string): StatChip => ({
    icon: METRICS[key].svg ?? METRICS[key].icon,
    value,
    label: METRICS[key].name,
  });
  return [
    chip('games', String(row.games)),
    chip('points', String(row.points)),
    chip('goals', String(stats.goals)),
    chip('assists', String(stats.assists)),
    chip('plusMinus', signed(stats.pm)),
    chip('balance', signed(stats.lr)),
  ];
}
