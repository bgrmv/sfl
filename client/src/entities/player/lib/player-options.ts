import { pictureOf } from './player-stats';
import type { ActivityGame, LeagueActivity } from '@sfl/domain';
import type { SelectOption, StatChip } from '@shared/ui/kit';

interface GameLike {
  status: string;
  playedAt: Date;
  statistics: readonly { playerId: string; isCaptain: boolean }[];
}

/** Published games only: a draft does not make a player active (GLOSSARY: Active player). */
export function gamesToActivity(games: readonly GameLike[]): ActivityGame[] {
  return games
    .filter(g => g.status === 'published')
    .map(g => ({
      playedAt: g.playedAt,
      playerIds: g.statistics.map(s => s.playerId),
      captainIds: g.statistics.filter(s => s.isCaptain).map(s => s.playerId),
    }));
}

interface PlayerLike {
  id: string;
  nickname: string;
}

export interface PlayerOptionsConfig {
  activity: LeagueActivity;
  /** `captains`: "Recent" is the recent captains; `active`: "Recent" is the active players. */
  recent: 'captains' | 'active';
  /** The reason a player cannot be chosen, `null` when he can. */
  disabledReason?: (playerId: string) => string | null;
  /** The numbers under the name (S10.127), none when left out. */
  stats?: (playerId: string) => readonly StatChip[];
}

/** Player to the option of `sfl-select`: "Recent" group first, an initial as the avatar. */
export function playerOptions(
  players: readonly PlayerLike[],
  { activity, recent, disabledReason, stats }: PlayerOptionsConfig,
): SelectOption[] {
  const recentSet =
    recent === 'captains' ? activity.recentCaptains : activity.active;
  return players.map(p => {
    const reason = disabledReason?.(p.id) ?? null;
    const chips = stats?.(p.id) ?? [];
    return {
      id: p.id,
      label: p.nickname,
      avatar: p.nickname.trim().charAt(0).toUpperCase(),
      ...(pictureOf(p) ? { photo: pictureOf(p) } : null),
      group: recentSet.has(p.id) ? 'Recent' : 'Others',
      ...(reason ? { disabled: reason } : null),
      ...(chips.length ? { stats: chips } : null),
    };
  });
}
