import type { FeatureKey } from '@shared/config/feature-flags';
import type { PagePath } from '@shared/config/page-flags';
import { FEATURE_PLACES } from './feature-places';

/** Where a flag works, the first word of its name (S10.217). */
export type FeatureArea = 'PUBLIC' | 'ADMIN';

export const areaOf = (key: FeatureKey): FeatureArea =>
  key.startsWith('FF_ADMIN_') ? 'ADMIN' : 'PUBLIC';

/** The name without FF_ and the area: PAGE_PLAYERS. */
const nameOf = (key: FeatureKey) => key.slice(`FF_${areaOf(key)}_`.length);

/** A page of the site with its flags: the page itself, its blocks and their details. */
export interface FeaturePage {
  readonly title: string;
  /** How FEATURE_PLACES calls the page: left out of the title of a flag that stands under it. */
  readonly called: string;
  /** The first words of the flags of this page, without FF_ and the area; the longest match wins. */
  readonly words: readonly string[];
  /** The address whose own flags must be on, else nobody sees the rest of the page. */
  readonly path?: PagePath;
}

export interface FeatureSection {
  readonly title: string;
  readonly area: FeatureArea;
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
    area: 'PUBLIC',
    pages: [
      page('Header, menu, footer', '', 'SHELL'),
      page('Names and look', '', 'DESIGN MEMORIAL'),
    ],
  },
  { title: 'Home', area: 'PUBLIC', pages: [page('Home', 'Home', 'HOME')] },
  {
    title: 'Games and seasons',
    area: 'PUBLIC',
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
    area: 'PUBLIC',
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
    area: 'PUBLIC',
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
    area: 'PUBLIC',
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
    title: 'For the developer',
    area: 'PUBLIC',
    pages: [page('States', 'States', 'STATES PAGE_STATES', '/states')],
  },
  {
    title: 'Admin',
    area: 'ADMIN',
    pages: [
      page('Overview and menu', 'Admin', 'PAGE_DASHBOARD DASHBOARD SIDEBAR'),
      page(
        'Games in the admin',
        'Admin',
        'PAGE_GAMES GAMES MISSING PAGE_PROCESS TODO PAGE_SCHEDULE PAGE_SEASON_CLOSE',
      ),
      page('The wizard of a game', 'The wizard', 'PAGE_WIZARD WIZARD HISTORY'),
      page(
        'Players in the admin',
        'Admin',
        'PAGE_PLAYERS PAGE_NEW_PLAYER PAGE_CLAIMS',
      ),
      page(
        'Users and rights',
        'Admin',
        'PAGE_USERS PAGE_CONNECT PAGE_PERMISSIONS PAGE_FEATURES',
      ),
      page(
        'Content in the admin',
        'Admin',
        'PAGE_COMMENTS PAGE_TAGS PAGE_MEDIA MEDIA',
      ),
      page(
        'Server and releases',
        'Admin',
        'PAGE_SERVER PAGE_VISITS PAGE_RELEASES',
      ),
      page('Backups', 'Backups', 'PAGE_BACKUPS', '/admin/backups'),
    ],
  },
];

export const FEATURE_PAGES: readonly FeaturePage[] = FEATURE_SECTIONS.flatMap(
  s => s.pages,
);

/** The page a flag belongs to, by the first words of its name; the spec keeps none without one. */
export function pageOf(key: FeatureKey): FeaturePage | undefined {
  const name = `${nameOf(key)}_`;
  const area = areaOf(key);
  let best: { page: FeaturePage; length: number } | undefined;
  for (const section of FEATURE_SECTIONS) {
    if (section.area !== area) continue;
    for (const page of section.pages) {
      for (const word of page.words) {
        if (name.startsWith(`${word}_`) && word.length > (best?.length ?? 0))
          best = { page, length: word.length };
      }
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
        ? nameOf(key).toLowerCase().replaceAll('_', ' ')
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
