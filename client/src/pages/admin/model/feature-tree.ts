import type { FeatureKey } from '@shared/config/feature-flags';
import type { PagePath } from '@shared/config/page-flags';
import { FEATURE_PLACES } from './feature-places';

/** A page of the site with its flags: the page itself, its blocks and their details. */
export interface FeaturePage {
  readonly title: string;
  /** How FEATURE_PLACES calls the page: left out of the title of a flag that stands under it. */
  readonly called: string;
  /** The first words of the flags of this page, without FF_; the longest match wins. */
  readonly words: readonly string[];
  /** The address whose own flags must be on, else nobody sees the rest of the page. */
  readonly path?: PagePath;
}

export interface FeatureSection {
  readonly title: string;
  readonly pages: readonly FeaturePage[];
}

const page = (
  title: string,
  called: string,
  words: string,
  path?: PagePath,
): FeaturePage => ({ title, called, words: words.split(' '), path });

/** Where to look for a flag (S10.208). The order is the one a person sees on the site. */
export const FEATURE_SECTIONS: readonly FeatureSection[] = [
  {
    title: 'On every page',
    pages: [
      page('Header, menu, footer', '', 'SHELL'),
      page('Names and look', '', 'DESIGN MEMORIAL'),
    ],
  },
  { title: 'Home', pages: [page('Home', 'Home', 'HOME')] },
  {
    title: 'Games and seasons',
    pages: [
      page('Games', 'Games', 'GAMES PAGE_GAMES DESIGN_SEASON_RIBBON', '/games'),
      page(
        "A game's page",
        'A game',
        'GAME PAGE_GAME',
        '/games/details/:season/:number',
      ),
      page('Calendar', 'Calendar', 'CALENDAR PAGE_CALENDAR', '/calendar'),
      page('Seasons', 'Seasons', 'SEASONS PAGE_SEASONS', '/seasons'),
      page('History', 'History', 'HISTORY PAGE_HISTORY', '/history'),
      page('Photo and video', 'Photo and video', 'MEDIA PAGE_MEDIA', '/media'),
      page('Tags', 'Tags', 'PAGE_TAGS', '/tags'),
    ],
  },
  {
    title: 'People and statistics',
    pages: [
      page('Statistics', 'Statistics', 'STATS PAGE_STATS', '/stats'),
      page('Players', 'Players', 'PLAYERS PAGE_PLAYERS', '/players'),
      page("A player's page", 'A player', 'PLAYER PAGE_PLAYER', '/players/:id'),
      page('Captains', 'Captains', 'CAPTAINS PAGE_CAPTAINS', '/captains'),
      page('Compare', 'Compare', 'COMPARE PAGE_COMPARE', '/compare'),
    ],
  },
  {
    title: 'Rules and news',
    pages: [
      page('Codex', 'Codex', 'RULES PAGE_RULES', '/rules'),
      page('Symbols', 'Symbols', 'PAGE_SYMBOLS', '/rules/symbols'),
      page(
        'How points work',
        'How points work',
        'SCORING PAGE_SCORING',
        '/scoring',
      ),
      page(
        'Compare systems',
        'Compare systems',
        'COMPARE_SYSTEMS PAGE_COMPARE_SYSTEMS',
        '/compare/systems',
      ),
      page('Vote', 'Vote', 'VOTE PAGE_VOTE', '/vote'),
      page(
        'Proposal or complaint',
        'Proposal or complaint',
        'SUGGEST PAGE_SUGGEST',
        '/suggest',
      ),
      page(
        'Release notes',
        'Release notes',
        'RELEASES PAGE_RELEASES',
        '/releases',
      ),
      page('Privacy', 'Privacy', 'PAGE_PRIVACY', '/privacy'),
    ],
  },
  {
    title: 'Account',
    pages: [
      page(
        'My profile',
        'My profile',
        'PROFILE PAGE_PROFILE AVATAR',
        '/profile',
      ),
      page('Notifications', 'Notifications', 'NOTIFICATIONS', '/notifications'),
      page('Sign in and registration', '', 'SIGN PAGE_REGISTER'),
      page(
        'Connect an account',
        'Connect an account',
        'CONNECT PAGE_CONNECT',
        '/connect',
      ),
    ],
  },
  {
    title: 'Admin',
    pages: [
      page('Overview and menu', 'Admin', 'ADMIN_DASHBOARD ADMIN_SIDEBAR'),
      page(
        'Games in the admin',
        'Admin',
        'ADMIN_CONFIRM ADMIN_GAMES ADMIN_MISSING ADMIN_PROCESS ADMIN_TODO ADMIN_SCHEDULE SEASON_CLOSE',
      ),
      page('The wizard of a game', 'The wizard', 'WIZARD ADMIN_HISTORY'),
      page(
        'Players in the admin',
        'Admin',
        'ADMIN_PLAYERS ADMIN_NEW_PLAYER ADMIN_CLAIMS',
      ),
      page(
        'Users and rights',
        'Admin',
        'ADMIN_USERS ADMIN_CONNECT ADMIN_PERMISSIONS',
      ),
      page(
        'Content in the admin',
        'Admin',
        'ADMIN_COMMENTS ADMIN_TAGS ADMIN_MEDIA',
      ),
      page('Server and releases', 'Admin', 'ADMIN_SERVER ADMIN_RELEASES'),
    ],
  },
  {
    title: 'For the developer',
    pages: [
      page('States', 'States', 'STATES PAGE_STATES', '/states'),
      page('The old pages', '', 'PAGE_LEGACY', '/legacy'),
    ],
  },
];

export const FEATURE_PAGES: readonly FeaturePage[] = FEATURE_SECTIONS.flatMap(
  s => s.pages,
);

/** The page a flag belongs to, by the first words of its name; the spec keeps none without one. */
export function pageOf(key: FeatureKey): FeaturePage | undefined {
  const name = `${key.slice('FF_'.length)}_`;
  let best: { page: FeaturePage; length: number } | undefined;
  for (const page of FEATURE_PAGES) {
    for (const word of page.words) {
      if (name.startsWith(`${word}_`) && word.length > (best?.length ?? 0))
        best = { page, length: word.length };
    }
  }
  return best?.page;
}

/** The first part of the hint, without the page it stands under: "The comments", "The page". */
export function featureTitle(key: FeatureKey): string {
  const { kind, where } = FEATURE_PLACES[key];
  const called = pageOf(key)?.called;
  const rest =
    called && where.startsWith(called)
      ? where.slice(called.length).replace(/^[,:]\s*/, '')
      : kind === 'unused'
        ? key.slice('FF_'.length).toLowerCase().replaceAll('_', ' ')
        : where;
  const title = rest.split(/[;:]/)[0].trim();
  return title ? title[0].toUpperCase() + title.slice(1) : 'The page';
}

/** A hint names another flag by its name in the code; a person reads its title and page. */
export function readable(text: string): string {
  return text.replace(/FF_[A-Z0-9_]+/g, name => {
    if (!(name in FEATURE_PLACES)) return name;
    const key = name as FeatureKey;
    return `“${pageOf(key)?.title}: ${featureTitle(key)}”`;
  });
}
