import type { VisitSection } from '@sfl/schemas';

/**
 * The section of a visit by the pattern of the route, so the id of a player or a game cannot get
 * into the counter (S9.4). `null`: not counted. The spec wants every route of the site here.
 */
export const VISIT_SECTION_OF: Readonly<Record<string, VisitSection | null>> = {
  home: 'home',
  players: 'players',
  'players/:id': 'player',
  stats: 'stats',
  captains: 'captains',
  games: 'games',
  'games/details/:season/:number': 'game',
  seasons: 'seasons',
  calendar: 'calendar',
  history: 'history',
  privacy: 'privacy',
  releases: 'releases',
  media: 'media',
  tags: 'tags',
  'tags/:slug': 'tags',
  rules: 'rules',
  'rules/symbols': 'rules',
  vote: 'vote',
  suggest: 'suggest',
  scoring: 'scoring',
  compare: 'compare',
  'compare/systems': 'compare',
  profile: 'profile',
  notifications: 'notifications',

  // Steps of signing in, a page for the developer and a wrong address are not sections
  'sign-in': null,
  register: null,
  connect: null,
  'connect/failed': null,
  'connect/:token': null,
  connected: null,
  states: null,
  '**': null,
};
