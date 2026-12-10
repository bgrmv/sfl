import {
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
  /** The direction inside the role (LB, CB...) the player prefers, null when unknown. */
  positionDetail: string | null;
  active: boolean;
  /** Games and points of the season in the chosen system; 0 without games. */
  games: number;
  points: number;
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
        (!position ||
          (position === 'none'
            ? !r.position
            : r.position === position || r.positionDetail === position)) &&
        (!q ||
          (byNumber
            ? String(r.number ?? '').startsWith(q)
            : r.nickname.toLocaleLowerCase().includes(q))),
    )
    .sort((a, b) =>
      sort === 'points'
        ? b.points - a.points || a.nickname.localeCompare(b.nickname)
        : a.nickname.localeCompare(b.nickname),
    );
}

/** `goals/assists/±/LP`; a player without a game this season has a dash. */
export function draftStatLine(stats: DraftStats | null): string {
  return stats
    ? `${stats.goals}/${stats.assists}/${signed(stats.pm)}/${signed(stats.lr)}`
    : '—';
}
