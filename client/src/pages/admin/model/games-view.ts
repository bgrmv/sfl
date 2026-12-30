import {
  friendlyDay,
  gameWeek,
  isGameDay,
  placeInSeason,
  saturdaysOfSeason,
  seasonOf,
} from '@sfl/domain';
import type { IGameDTO } from '@entities/game';
import type { RibbonState } from '@shared/ui/kit';
import {
  checklistOf,
  isMyPending,
  isOnReview,
  isSaved,
  isToConfirm,
  waitsFor,
} from './confirm-queue';

/**
 * The page Games of the admin (S10.120): every game of the working season and its missing
 * Saturdays in one list, shown as a table, a calendar or cards with the same filters.
 */

/** The state of a game for the signed-in person, in the words of the ribbon of Saturdays. */
export type GameMark = Extract<
  RibbonState,
  'played' | 'confirm' | 'draft' | 'new' | 'skipped' | 'missed'
>;

export function markOf(game: IGameDTO, me: string | undefined): GameMark {
  if (game.status === 'published') return 'played';
  if (game.status === 'skipped') return 'skipped';
  // Saved but not ready for the confirmations: still being filled, as in the wizard
  if (
    (game.status !== 'draft' && game.status !== 'review') ||
    !checklistOf(game).every(c => c.ok)
  )
    return 'new';
  return waitsFor(game, me) ? 'confirm' : 'draft';
}

export const GAMES_VIEWS = [
  { key: 'table', label: 'Table', icon: 'view-table' },
  { key: 'calendar', label: 'Calendar', icon: 'calendar' },
  { key: 'cards', label: 'Cards', icon: 'view-cards' },
] as const;
export type GamesView = (typeof GAMES_VIEWS)[number]['key'];

/** The view from `?view=`; the table by default. */
export const viewOf = (value: string | undefined): GamesView =>
  GAMES_VIEWS.find(v => v.key === value)?.key ?? 'table';

/** The filters, as `?show=` names them; `mine` and `confirm` are the old addresses too. */
export const GAMES_SHOWS = [
  { key: 'all', label: 'All' },
  { key: 'review', label: 'On review' },
  { key: 'mine', label: 'My pending' },
  { key: 'confirm', label: 'To confirm' },
  { key: 'published', label: 'Published' },
  { key: 'missing', label: 'Missing' },
] as const;
export type GamesShow = (typeof GAMES_SHOWS)[number]['key'];

export const showOf = (value: string | undefined): GamesShow =>
  GAMES_SHOWS.find(s => s.key === value)?.key ?? 'all';

/** A Saturday of the list: a saved game, or a passed Saturday without one (no `game`). */
export interface GameItem {
  readonly number: number;
  /** The Saturday, `2026-01-24`: the wizard opens a missing one with it. */
  readonly iso: string;
  readonly game?: IGameDTO;
  readonly mark: GameMark;
  /** The Saturday of today: its game is still to be started (S10.197). */
  readonly today?: boolean;
}

/** The saved games of the season and its missing Saturdays, by number. */
export function seasonItems(
  games: readonly IGameDTO[],
  missing: readonly number[],
  season: number,
  me?: string,
): GameItem[] {
  const saturdays = saturdaysOfSeason(season);
  const iso = (n: number) => saturdays[n - 1]?.toISOString().slice(0, 10) ?? '';
  return [
    ...games.filter(isSaved).map(game => ({
      number: game.number,
      iso: friendlyDay(game.number) ?? iso(game.number),
      game,
      mark: markOf(game, me),
    })),
    ...missing.map(number => ({
      number,
      iso: iso(number),
      mark: 'missed' as const,
    })),
  ].sort((a, b) => placeInSeason(a.number) - placeInSeason(b.number));
}

export function shows(
  item: GameItem,
  show: GamesShow,
  me: string | undefined,
): boolean {
  const g = item.game;
  switch (show) {
    case 'all':
      return true;
    case 'missing':
      return !g;
    case 'published':
      return g?.status === 'published';
    case 'review':
      return !!g && isOnReview(g);
    case 'mine':
      return !!g && isMyPending(g, me);
    case 'confirm':
      return !!g && isToConfirm(g, me);
  }
}

/** The Saturday of today while its game is not saved: the first thing to do (S10.197). */
export function todayItem(
  games: readonly IGameDTO[],
  season: number,
  now: Date,
): GameItem | null {
  // The day of the person's calendar as the UTC day the league counts in
  const day = new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
  );
  if (!isGameDay(day) || seasonOf(day) !== season) return null;
  const number = gameWeek(day);
  if (games.some(g => isSaved(g) && g.number === number)) return null;
  return {
    number,
    iso: day.toISOString().slice(0, 10),
    mark: 'missed',
    today: true,
  };
}

const SECTIONS = [
  { key: 'work', title: 'Need work' },
  { key: 'published', title: 'Published' },
  { key: 'skipped', title: 'Skipped weeks' },
] as const;
export type WorkSection = (typeof SECTIONS)[number]['key'];

const sectionOf = ({ game }: GameItem): WorkSection =>
  game?.status === 'published' || game?.status === 'skipped'
    ? game.status
    : 'work';

/** The games by what they need: work first, even when there is none (S10.197). */
export function workSections(
  items: readonly GameItem[],
): { key: WorkSection; title: string; items: GameItem[] }[] {
  return SECTIONS.map(s => ({
    ...s,
    items: items.filter(i => sectionOf(i) === s.key),
  })).filter(s => s.key === 'work' || s.items.length);
}

/** The games of a captain and of a player; an empty id asks for nobody. */
export function gamesOf(
  items: readonly GameItem[],
  { captain, player }: { captain: string; player: string },
): GameItem[] {
  const has = (i: GameItem, id: string, asCaptain: boolean) =>
    !id ||
    !!i.game?.statistics.some(
      s => s.playerId === id && (!asCaptain || s.isCaptain),
    );
  return items.filter(i => has(i, captain, true) && has(i, player, false));
}
