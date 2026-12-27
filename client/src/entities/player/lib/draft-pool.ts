import { byName } from '@shared/i18n';
import { positionCode } from '@sfl/schemas';
import type { LeagueActivity } from '@sfl/domain';
import {
  METRICS,
  metricInfo,
  type MetricKey,
} from '@shared/config/metric-catalog';
import {
  filterByTraits,
  NO_POSITION,
  type SelectFilterState,
  type StatChip,
} from '@shared/ui/kit';
import {
  ALL_TIME,
  adminCallName,
  adminNameOf,
  isNew,
  ratingOf,
  seasonMetadata,
  signed,
  type PlayerLike,
  type RatingSystem,
  type SeasonKey,
} from './player-stats';
import { PLAYER_FILTERS, playerTraits } from './player-options';

export interface DraftStats {
  goals: number;
  assists: number;
  /** Plus-minus and the last result in the chosen scoring system. */
  pm: number;
  lr: number;
}

export interface DraftRow {
  id: string;
  /** How the league calls him, see `adminCallName`. */
  name: string;
  /** The name of the person, searched too. */
  displayName: string;
  number: number | null;
  /** The position the player prefers (his profile), null when unknown. */
  position: string | null;
  /** The direction inside the role (SEA, CENTER...) the player prefers, null when unknown. */
  positionDetail: string | null;
  /** By the keys of `PLAYER_FILTERS`: `active`, `recentCaptain`. */
  traits: readonly string[];
  /** Games and points of the season in the chosen system; 0 without games. */
  games: number;
  points: number;
  /** Points of the whole career in the chosen system: the order of a season with no games yet. */
  careerPoints: number;
  stats: DraftStats | null;
  /** His first five games (GLOSSARY «Новичок», S10.46). */
  isNew: boolean;
}

export interface DraftPoolConfig {
  activity: LeagueActivity;
  system: RatingSystem;
  season: SeasonKey;
  /** The chips "is / is not" of `PLAYER_FILTERS`; everybody when left out. */
  filters?: SelectFilterState;
  query: string;
  sort?: 'name' | 'points';
}

/**
 * Players for the draft: searched by name, nickname or number, narrowed by the chips "is / is not" and
 * with the numbers of the season next to the name. Without any history nobody is rare, so
 * "Active" hides nobody.
 */
export function draftPool(
  players: readonly PlayerLike[],
  { activity, system, season, filters, query, sort }: DraftPoolConfig,
): DraftRow[] {
  const q = query.trim().toLocaleLowerCase();
  const byNumber = /^\d+$/.test(q);
  const rows = players.map(p => {
    const m = seasonMetadata(p, season);
    const rating = m && m.totalGames > 0 ? ratingOf(m, system) : null;
    const career = seasonMetadata(p, ALL_TIME);
    const pref = (p as { position?: string | null }).position ?? null;
    const prefDetail =
      (p as { positionDetail?: string | null }).positionDetail ?? null;
    return {
      id: p.id,
      name: adminCallName(p),
      displayName: adminNameOf(p),
      number: p.number ?? null,
      position: pref,
      positionDetail: prefDetail,
      traits: playerTraits(p.id, activity),
      isNew: isNew(p),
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
  });
  return filterByTraits(rows, PLAYER_FILTERS, filters ?? {})
    .filter(
      r =>
        !q ||
        (byNumber
          ? String(r.number ?? '').startsWith(q)
          : [r.name, r.displayName].some(text =>
              text.toLocaleLowerCase().includes(q),
            )),
    )
    .sort((a, b) =>
      sort === 'points'
        ? b.points - a.points ||
          b.careerPoints - a.careerPoints ||
          byName(a.name, b.name)
        : byName(a.name, b.name),
    );
}

/** A preferred role or code (`DEF`, `DS`), `None` for no role. */
export function matchesPosition(
  row: Pick<DraftRow, 'position' | 'positionDetail'>,
  position: string,
): boolean {
  if (position === NO_POSITION) return !row.position;
  return (
    row.position === position ||
    positionCode(row.position, row.positionDetail) === position
  );
}

/** The players of any of the positions; everybody when none is chosen (S10.84). */
export function byPositions<
  T extends Pick<DraftRow, 'position' | 'positionDetail'>,
>(rows: readonly T[], positions: readonly string[]): T[] {
  return rows.filter(
    r => !positions.length || positions.some(p => matchesPosition(r, p)),
  );
}

/**
 * How many players each choice of the position filter has (S10.113): `All`, every role,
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
      add(NO_POSITION);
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
    label: metricInfo(key).name,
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
