import type { FeatureKey } from './feature-catalog';

/**
 * The flags a page needs, by its address: the one source for the guard of the route, the menu,
 * the footer, the tabs and every link (S10.170). All of them must be on, else the page does not
 * exist for the person. The first match wins, so an exact address stands before `:id`.
 * An address that is not here is always open.
 */
export const PAGE_FLAGS = {
  '/players': ['FF_PAGE_PLAYERS', 'FF_PLAYERS_RANKING'],
  '/players/:id': ['FF_PAGE_PLAYER'],
  '/stats': ['FF_PAGE_STATS'],
  '/captains': ['FF_PAGE_CAPTAINS'],
  '/games': ['FF_PAGE_GAMES', 'FF_GAMES_LIST'],
  '/games/details/:season/:number': ['FF_PAGE_GAME'],
  '/seasons': ['FF_PAGE_SEASONS'],
  '/calendar': ['FF_PAGE_CALENDAR', 'FF_CALENDAR_PAGE'],
  '/history': ['FF_PAGE_HISTORY', 'FF_HISTORY_PAGE'],
  '/privacy': ['FF_PAGE_PRIVACY'],
  '/releases': ['FF_PAGE_RELEASES', 'FF_RELEASES_PAGE'],
  '/states': ['FF_PAGE_STATES', 'FF_STATES_PAGE'],
  '/media': ['FF_PAGE_MEDIA', 'FF_MEDIA_PAGE'],
  '/tags': ['FF_PAGE_TAGS'],
  '/tags/:slug': ['FF_PAGE_TAGS'],
  '/rules/symbols': ['FF_PAGE_SYMBOLS'],
  '/rules': ['FF_PAGE_RULES', 'FF_RULES_PAGE'],
  '/vote': ['FF_PAGE_VOTE', 'FF_VOTE_PAGE'],
  '/suggest': ['FF_PAGE_SUGGEST', 'FF_SUGGEST_PAGE'],
  '/scoring': ['FF_PAGE_SCORING', 'FF_SCORING_PAGE'],
  '/compare/systems': ['FF_PAGE_COMPARE_SYSTEMS', 'FF_COMPARE_SYSTEMS'],
  '/compare': ['FF_PAGE_COMPARE', 'FF_COMPARE_PEOPLE'],
  '/profile': ['FF_PAGE_PROFILE'],
  '/notifications': ['FF_NOTIFICATIONS'],
  '/register': ['FF_PAGE_REGISTER'],
  '/connect': ['FF_PAGE_CONNECT', 'FF_CONNECT_PAGES'],
  '/connect/failed': ['FF_PAGE_CONNECT'],
  '/connect/:token': ['FF_PAGE_CONNECT'],
  '/connected': ['FF_PAGE_CONNECT'],
  '/legacy': ['FF_PAGE_LEGACY'],

  '/admin/games': ['FF_ADMIN_CONFIRM'],
  '/admin/season-close': ['FF_SEASON_CLOSE'],
  '/admin/process': ['FF_ADMIN_PROCESS'],
  '/admin/process/:season/:number': ['FF_ADMIN_PROCESS'],
  '/admin/players': ['FF_ADMIN_PLAYERS'],
  '/admin/players/new': ['FF_ADMIN_NEW_PLAYER'],
  '/admin/players/:id': ['FF_ADMIN_PLAYERS'],
  '/admin/connect': ['FF_ADMIN_CONNECT'],
  '/admin/users': ['FF_ADMIN_USERS'],
  '/admin/users/:id': ['FF_ADMIN_USERS'],
  '/admin/permissions': ['FF_ADMIN_PERMISSIONS'],
  '/admin/features': ['FF_ADMIN_PERMISSIONS'],
  '/admin/schedule': ['FF_ADMIN_SCHEDULE'],
  '/admin/claims': ['FF_ADMIN_CLAIMS'],
  '/admin/comments': ['FF_ADMIN_COMMENTS'],
  '/admin/tags': ['FF_ADMIN_TAGS'],
  '/admin/media': ['FF_ADMIN_MEDIA'],
  '/admin/server': ['FF_ADMIN_SERVER'],
  '/admin/releases': ['FF_ADMIN_RELEASES'],
} as const satisfies Readonly<Record<string, readonly FeatureKey[]>>;

export type PagePath = keyof typeof PAGE_FLAGS;

const PAGES = Object.entries(PAGE_FLAGS).map(([path, flags]) => ({
  parts: path.split('/'),
  flags: flags as readonly FeatureKey[],
}));

/** A `routerLink`: an address or its parts. */
export type PageLink = string | readonly unknown[];

/** The flags of the page a link leads to; empty: the page is always open. */
export function flagsOfPage(link: PageLink): readonly FeatureKey[] {
  const address = typeof link === 'string' ? link : link.join('/');
  const parts = address.split(/[?#]/)[0].split('/');
  return (
    PAGES.find(
      p =>
        p.parts.length === parts.length &&
        p.parts.every((part, i) => part.startsWith(':') || part === parts[i]),
    )?.flags ?? []
  );
}
