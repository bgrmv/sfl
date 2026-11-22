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
  passes: number;
  /** Plus-minus and the last result in the chosen scoring system. */
  pm: number;
  lr: number;
}

export interface DraftRow {
  id: string;
  nickname: string;
  active: boolean;
  stats: DraftStats | null;
}

export interface DraftPoolConfig {
  active: ReadonlySet<string>;
  system: RatingSystem;
  season: SeasonKey;
  status: DraftStatus;
  query: string;
}

/**
 * Players for the draft: searched by nickname, narrowed by "is active / is not active" and
 * with the numbers of the season next to the name. Without any history nobody is rare, so
 * nobody is hidden.
 */
export function draftPool(
  players: readonly PlayerLike[],
  { active, system, season, status, query }: DraftPoolConfig,
): DraftRow[] {
  const q = query.trim().toLocaleLowerCase();
  const hasHistory = active.size > 0;
  return players
    .map(p => {
      const m = seasonMetadata(p, season);
      const rating = m && m.totalGames > 0 ? ratingOf(m, system) : null;
      return {
        id: p.id,
        nickname: p.nickname,
        active: !hasHistory || active.has(p.id),
        stats:
          m && rating
            ? {
                goals: m.totalGoals,
                passes: m.totalPasses,
                pm: rating.plusMinus,
                lr: rating.lastResult,
              }
            : null,
      };
    })
    .filter(
      r =>
        (status === 'any' || (status === 'active') === r.active) &&
        (!q || r.nickname.toLocaleLowerCase().includes(q)),
    )
    .sort((a, b) => a.nickname.localeCompare(b.nickname));
}

/** `goals/passes/±/LP`; a player without a game this season has a dash. */
export function draftStatLine(stats: DraftStats | null): string {
  return stats
    ? `${stats.goals}/${stats.passes}/${signed(stats.pm)}/${signed(stats.lr)}`
    : '—';
}
