import type { FeatureKey } from './features.js';

/**
 * The flags a page needs, by its address: the one source for the guard of the route, the menu,
 * the footer, the tabs and every link (S10.170), and for the server, which writes the head of
 * the page (S10.78). All of them must be on, else the page does not
 * exist for the person. The first match wins, so an exact address stands before `:id`.
 * An address that is not here is always open: Home, Sign in and `/admin`, which without its
 * Overview leads to the first page of the admin that is on.
 */
export const PAGE_FLAGS = {
  '/players': ['FF_PUBLIC_PAGE_PLAYERS', 'FF_PUBLIC_PLAYERS_RANKING'],
  '/players/:id': ['FF_PUBLIC_PAGE_PLAYER'],
  '/stats': ['FF_PUBLIC_PAGE_STATS'],
  '/captains': ['FF_PUBLIC_PAGE_CAPTAINS'],
  '/games': ['FF_PUBLIC_PAGE_GAMES', 'FF_PUBLIC_GAMES_LIST'],
  '/games/details/:season/:number': ['FF_PUBLIC_PAGE_GAME'],
  '/seasons': ['FF_PUBLIC_PAGE_SEASONS'],
  '/calendar': ['FF_PUBLIC_PAGE_CALENDAR', 'FF_PUBLIC_CALENDAR_PAGE'],
  '/history': ['FF_PUBLIC_PAGE_HISTORY', 'FF_PUBLIC_HISTORY_PAGE'],
  '/privacy': ['FF_PUBLIC_PAGE_PRIVACY'],
  '/releases': ['FF_PUBLIC_PAGE_RELEASES', 'FF_PUBLIC_RELEASES_PAGE'],
  '/states': ['FF_PUBLIC_PAGE_STATES', 'FF_PUBLIC_STATES_PAGE'],
  '/media': ['FF_PUBLIC_PAGE_MEDIA', 'FF_PUBLIC_MEDIA_PAGE'],
  '/tags': ['FF_PUBLIC_PAGE_TAGS'],
  '/tags/:slug': ['FF_PUBLIC_PAGE_TAGS'],
  '/rules/symbols': ['FF_PUBLIC_PAGE_SYMBOLS'],
  '/rules': ['FF_PUBLIC_PAGE_RULES', 'FF_PUBLIC_RULES_PAGE'],
  '/vote': ['FF_PUBLIC_PAGE_VOTE', 'FF_PUBLIC_VOTE_PAGE'],
  '/suggest': ['FF_PUBLIC_PAGE_SUGGEST', 'FF_PUBLIC_SUGGEST_PAGE'],
  '/scoring': ['FF_PUBLIC_PAGE_SCORING', 'FF_PUBLIC_SCORING_PAGE'],
  '/compare/systems': [
    'FF_PUBLIC_PAGE_COMPARE_SYSTEMS',
    'FF_PUBLIC_COMPARE_SYSTEMS',
  ],
  '/compare': ['FF_PUBLIC_PAGE_COMPARE', 'FF_PUBLIC_COMPARE_PEOPLE'],
  '/profile': ['FF_PUBLIC_PAGE_PROFILE'],
  '/notifications': ['FF_PUBLIC_NOTIFICATIONS'],
  '/register': ['FF_PUBLIC_PAGE_REGISTER'],
  '/connect': ['FF_PUBLIC_PAGE_CONNECT', 'FF_PUBLIC_CONNECT_PAGES'],
  '/connect/failed': ['FF_PUBLIC_PAGE_CONNECT'],
  '/connect/:token': ['FF_PUBLIC_PAGE_CONNECT'],
  '/connected': ['FF_PUBLIC_PAGE_CONNECT'],

  '/admin/wizard': ['FF_ADMIN_PAGE_WIZARD'],
  '/admin/wizard/:season/:number': ['FF_ADMIN_PAGE_WIZARD'],
  '/admin/games': ['FF_ADMIN_PAGE_GAMES'],
  '/admin/season-close': ['FF_ADMIN_PAGE_SEASON_CLOSE'],
  '/admin/process': ['FF_ADMIN_PAGE_PROCESS'],
  '/admin/process/:season/:number': ['FF_ADMIN_PAGE_PROCESS'],
  '/admin/players': ['FF_ADMIN_PAGE_PLAYERS'],
  '/admin/players/new': ['FF_ADMIN_PAGE_NEW_PLAYER'],
  '/admin/players/:id': ['FF_ADMIN_PAGE_PLAYERS'],
  '/admin/connect': ['FF_ADMIN_PAGE_CONNECT'],
  '/admin/users': ['FF_ADMIN_PAGE_USERS'],
  '/admin/users/:id': ['FF_ADMIN_PAGE_USERS'],
  '/admin/permissions': ['FF_ADMIN_PAGE_PERMISSIONS'],
  '/admin/features': ['FF_ADMIN_PAGE_FEATURES'],
  '/admin/schedule': ['FF_ADMIN_PAGE_SCHEDULE'],
  '/admin/claims': ['FF_ADMIN_PAGE_CLAIMS'],
  '/admin/comments': ['FF_ADMIN_PAGE_COMMENTS'],
  '/admin/tags': ['FF_ADMIN_PAGE_TAGS'],
  '/admin/media': ['FF_ADMIN_PAGE_MEDIA'],
  '/admin/server': ['FF_ADMIN_PAGE_SERVER'],
  '/admin/visits': ['FF_ADMIN_PAGE_VISITS'],
  '/admin/backups': ['FF_ADMIN_PAGE_BACKUPS'],
  '/admin/releases': ['FF_ADMIN_PAGE_RELEASES'],
} as const satisfies Readonly<Record<string, readonly FeatureKey[]>>;

export type PagePath = keyof typeof PAGE_FLAGS;

const PAGES = Object.entries(PAGE_FLAGS).map(([path, flags]) => ({
  path: path as PagePath,
  parts: path.split('/'),
  flags: flags as readonly FeatureKey[],
}));

/** A `routerLink`: an address or its parts. */
export type PageLink = string | readonly unknown[];

function find(link: PageLink) {
  const address = typeof link === 'string' ? link : link.join('/');
  const parts = address.split(/[?#]/)[0].split('/');
  return PAGES.find(
    p =>
      p.parts.length === parts.length &&
      p.parts.every((part, i) => part.startsWith(':') || part === parts[i]),
  );
}

/** The page a link leads to, `/players/:id`; none: always open, or no such page. */
export const pageOf = (link: PageLink): PagePath | undefined =>
  find(link)?.path;

/** The flags of the page a link leads to; empty: the page is always open. */
export const flagsOfPage = (link: PageLink): readonly FeatureKey[] =>
  find(link)?.flags ?? [];
