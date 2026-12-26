import {
  adminCallName,
  isArchived,
  pictureOf,
  type PlayerLike as Person,
} from './player-stats';
import type { ActivityGame, LeagueActivity } from '@sfl/domain';
import type { SelectFilter, SelectOption, StatChip } from '@shared/ui/kit';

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
  displayName: string;
  wholeName?: string;
  user?: Person['user'];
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

/** The filter chips of a list of players (S10.83); the keys are the traits of `playerOptions`. */
export const PLAYER_FILTERS: readonly SelectFilter[] = [
  { key: 'active', label: 'Active' },
  { key: 'recentCaptain', label: 'Recent captain' },
];

/**
 * What is known of a player, by the keys of `PLAYER_FILTERS`. Without the history of the games
 * nobody is known to be rare, so everybody counts as active.
 */
export function playerTraits(id: string, activity: LeagueActivity): string[] {
  return [
    ...(!activity.active.size || activity.active.has(id) ? ['active'] : []),
    ...(activity.recentCaptains.has(id) ? ['recentCaptain'] : []),
  ];
}

/**
 * Who is offered in a list of choice (S8.32): not the archived, unless chosen already (`kept`).
 * The deceased stay: the games of the past are still filled in.
 */
export function offeredPlayers<T extends { id: string; user?: unknown }>(
  players: readonly T[],
  kept: ReadonlySet<string> = new Set(),
): T[] {
  return players.filter(
    p => !isArchived(p as Pick<Person, 'user'>) || kept.has(p.id),
  );
}

/** The name and the face of a player in an option of the admin: the photo, or the first letter (S10.85). */
export function playerFace(
  p: PlayerLike,
): Pick<SelectOption, 'label' | 'avatar' | 'photo'> {
  const photo = pictureOf(p);
  return {
    label: adminCallName(p),
    avatar: adminCallName(p).trim().charAt(0).toUpperCase(),
    ...(photo ? { photo } : null),
  };
}

/** Player to the option of `sfl-select`: "Recent" group first, an initial as the avatar. */
export function playerOptions(
  players: readonly PlayerLike[],
  { activity, recent, disabledReason, stats }: PlayerOptionsConfig,
): SelectOption[] {
  const recentSet =
    recent === 'captains' ? activity.recentCaptains : activity.active;
  // The select shows the groups in the order they first appear
  const ordered = [
    ...players.filter(p => recentSet.has(p.id)),
    ...players.filter(p => !recentSet.has(p.id)),
  ];
  return ordered.map(p => {
    const reason = disabledReason?.(p.id) ?? null;
    const chips = stats?.(p.id) ?? [];
    return {
      id: p.id,
      ...playerFace(p),
      traits: playerTraits(p.id, activity),
      group: recentSet.has(p.id) ? 'Recent' : 'Others',
      ...(reason ? { disabled: reason } : null),
      ...(chips.length ? { stats: chips } : null),
    };
  });
}
