import { monthsBefore, ACTIVITY_MONTHS, seasonOf } from '@sfl/domain';
import {
  positionCode,
  type EnumPlayerPosition,
  type EnumPlayerPositionDetail,
} from '@sfl/schemas';
import {
  isArchived,
  isDeceased,
  isNew,
  seasonMetadata,
  type PlayerLike,
} from '@entities/player';
import type { RatingSystemName } from '@shared/store/rating-system.store';
import { adminPlayerRows, type AdminPlayerRow } from './player-profile';

/** The views of the players of the admin (S10.184, S10.218). */
export const PLAYER_VIEWS = [
  'All',
  'Active',
  'Captains',
  'Archive',
  'Hidden names',
] as const;
export type PlayerView = (typeof PLAYER_VIEWS)[number];

export type PlayerStatus =
  'Active' | 'Rare' | 'In the archive' | 'Passed away' | '';
export type PlayerAccount = 'Google' | 'Not signed in yet' | 'None';

/** The player as the staff gets him: the account without its address is enough here. */
export type ListedPlayer = PlayerLike & {
  note?: string;
  position?: string | null;
  positionDetail?: string | null;
  tournamentSeasons?: readonly number[];
};

export interface LeaguePlayerRow extends AdminPlayerRow {
  position: EnumPlayerPosition | null;
  positionDetail: EnumPlayerPositionDetail | null;
  /** `DS`: what the table sorts and filters by. */
  positionCode: string;
  /** The games of the season he captained: the games make a captain, no mark (S10.135). */
  captained: number;
  /** Plays the captains tournament of the season (S10.138). */
  entrant: boolean;
  /** His first five games (GLOSSARY «Новичок», S10.46). */
  isNew: boolean;
  account: PlayerAccount;
  /** Empty while it is not known who played lately. */
  status: PlayerStatus;
}

/** Whether the person behind the player can sign in, in words; the address is never told. */
export function accountOf(player: { user?: unknown }): PlayerAccount {
  const user = player.user as { hasGoogle?: boolean; email?: string } | string;
  if (!user || typeof user === 'string') return 'None';
  if (user.hasGoogle) return 'Google';
  return user.email ? 'Not signed in yet' : 'None';
}

function statusOf(
  player: PlayerLike,
  active: ReadonlySet<string> | null,
): PlayerStatus {
  if (isDeceased(player)) return 'Passed away';
  if (isArchived(player)) return 'In the archive';
  if (!active) return '';
  return active.has(player.id) ? 'Active' : 'Rare';
}

/** `active`: who played in the last six months (GLOSSARY «Активный игрок»), `null` until known. */
export function leaguePlayers(
  players: readonly ListedPlayer[],
  season: number,
  system: RatingSystemName,
  active: ReadonlySet<string> | null,
): LeaguePlayerRow[] {
  const rows = adminPlayerRows(players, season, system);
  return players.map((p, i) => ({
    ...rows[i],
    position: (p.position ?? null) as EnumPlayerPosition | null,
    positionDetail: (p.positionDetail ??
      null) as EnumPlayerPositionDetail | null,
    positionCode: positionCode(p.position, p.positionDetail),
    captained:
      seasonMetadata(p, String(season))?.captainedGamesIds?.length ?? 0,
    entrant: !!p.tournamentSeasons?.includes(season),
    isNew: isNew(p),
    account: accountOf(p),
    status: statusOf(p, active),
  }));
}

export function inView(row: LeaguePlayerRow, view: PlayerView): boolean {
  switch (view) {
    case 'Active':
      return row.status === 'Active';
    case 'Captains':
      return row.captained > 0 || row.entrant;
    case 'Archive':
      return row.status === 'In the archive';
    case 'Hidden names':
      return !!row.hidden;
    default:
      return true;
  }
}

/**
 * The round to ask the statistics from, to learn who played lately: the first one of the season
 * the last six months begin in, so the answer is one or two seasons and not the whole career.
 */
export const activeSince = (today: Date): string =>
  `${seasonOf(monthsBefore(today, ACTIVITY_MONTHS))}-1`;
