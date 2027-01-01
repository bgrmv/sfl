import type { FeatureKey } from '@shared/config/feature-flags';
import { PAGE_FLAGS } from '@shared/config/page-flags';

/** What a flag switches: a whole page, a block of a page, a detail of a block, or nothing yet. */
export type FeatureKind = 'page' | 'block' | 'element' | 'unused';

export interface FeaturePlace {
  readonly kind: FeatureKind;
  /** Where to look for it, in the words of the site. */
  readonly where: string;
  /** The page to open; none when there is no way to it by a link. */
  readonly link?: string;
}

const place =
  (kind: FeatureKind) =>
  (where: string, link?: string): FeaturePlace => ({ kind, where, link });
const page = place('page');
const block = place('block');
const element = place('element');
const unused = place('unused')('Not used by the site yet');

/** Where each flag hangs (S10.170, S10.171): the hint and the link on the page of the flags. */
export const FEATURE_PLACES: Readonly<Record<FeatureKey, FeaturePlace>> = {
  FF_PUBLIC_SHELL_SEARCH: element('Header, the search field', '/home'),
  FF_PUBLIC_SHELL_THEME_SWITCH: element(
    'The theme: the header, the account menu, the menu on a phone, the footer, the profile',
    '/home',
  ),
  FF_PUBLIC_SHELL_LANGUAGE: element(
    'The language of the site, by the browser or by the button in the header',
    '/home',
  ),
  FF_PUBLIC_SHELL_FOOTER: block('The footer of every page', '/home'),
  FF_PUBLIC_SHELL_INSTALL: element(
    'Footer, the site as an app; needs FF_PUBLIC_SHELL_FOOTER; not seen on a computer without the offer of the browser',
    '/home',
  ),
  FF_PUBLIC_SHELL_MENU_MORE: block(
    'The menu of every page: the header, on a phone the bar at the bottom',
    '/home',
  ),
  FF_PUBLIC_SHELL_VISITS: element(
    'Counting of visits; the numbers are in Admin, Visits',
    '/admin/visits',
  ),
  FF_PUBLIC_SHELL_RELEASE_LINK: element(
    "Footer, the link What's new; needs FF_PUBLIC_SHELL_FOOTER",
    '/home',
  ),
  FF_PUBLIC_SHELL_BETA_WELCOME: block(
    'The welcome window, once in a browser: open the site in a private window',
    '/home',
  ),
  FF_PUBLIC_DESIGN_FLIP_BOARD: unused,
  FF_PUBLIC_DESIGN_SEASON_RIBBON: block(
    'The ribbon of Saturdays on Games and Home',
    '/games',
  ),
  FF_PUBLIC_DESIGN_PERSON_NAME_TIP: element(
    'The tooltip over the name of a person: Statistics, Players, admin',
    '/stats',
  ),
  FF_PUBLIC_MEMORIAL_RIBBON: element(
    'The black ribbon at the picture of a person who died, without one at the name',
    '/stats',
  ),
  FF_PUBLIC_NOTIFICATIONS: page(
    'Notifications, the page and the bell in the header and the admin menu',
    '/notifications',
  ),
  FF_PUBLIC_HOME_LAYOUT: block(
    'Home, the whole look: the last game, the captains of Saturday, the season, who leads; off: the former blocks by their own flags',
    '/home',
  ),
  FF_PUBLIC_HOME_NEXT_GAME: block('Home, Next game', '/home'),
  FF_PUBLIC_HOME_LAST_GAME: block('Home, the last game', '/home'),
  FF_PUBLIC_HOME_KPIS: block('Home, the numbers of the season', '/home'),
  FF_PUBLIC_HOME_TOP_SEASON: block('Home, the top of the season', '/home'),
  FF_PUBLIC_HOME_HOT: block('Home, Hot right now', '/home'),
  FF_PUBLIC_HOME_FORM: block('Home, goals and wins of the teams', '/home'),
  FF_PUBLIC_HOME_ON_THIS_DAY: block('Home, On this day', '/home'),
  FF_PUBLIC_HOME_BIRTHDAYS: block(
    'Home, Birthdays of this month and the next three; not of who hides it',
    '/home',
  ),
  FF_PUBLIC_HOME_MINI_CALENDAR: block(
    'Home, the calendar of the month',
    '/home',
  ),
  FF_PUBLIC_HOME_VOTE: block('Home, the open vote', '/home'),
  FF_PUBLIC_HOME_CAPTAINS: block('Home, Captains', '/home'),
  FF_PUBLIC_HOME_PLAYER_FOCUS: block('Home, the player of the week', '/home'),
  FF_PUBLIC_HOME_PHOTOS: block(
    'Home, Fresh photos; hidden while there are no photos',
    '/home',
  ),
  FF_PUBLIC_HOME_COVERS: block(
    'Home, the preview of a game on its card; a game without photos has none',
    '/home',
  ),
  FF_PUBLIC_HOME_COMMENTS: block('Home, Latest comments', '/home'),
  FF_PUBLIC_HOME_LATEST_GAMES: block('Home, Latest games', '/home'),
  FF_PUBLIC_HOME_EXPLORE: block('Home, the tiles Explore', '/home'),
  FF_PUBLIC_HOME_JOIN: block(
    'Home, the call to sign in; only a guest sees it',
    '/home',
  ),
  FF_PUBLIC_GAMES_LIST: page('Games, the content of the page', '/games'),
  FF_PUBLIC_GAMES_VIEWS: block(
    'Games, posters, season and goals above the table',
    '/games',
  ),
  FF_PUBLIC_GAMES_LADDER: block(
    'Games, the line of the score of each team; the view Goals, off shows the lead in columns',
    '/games?view=goals',
  ),
  FF_PUBLIC_GAMES_COVERS: block(
    'Games, the preview on the posters and in Season; a game without photos has none',
    '/games',
  ),
  FF_PUBLIC_GAMES_FRIENDLY: block(
    'Games, the friendly games between the Saturdays; their pages and the line on the page of a player',
    '/games',
  ),
  FF_PUBLIC_GAMES_UPSETS: block(
    'Games, the mark of an unexpected win and the tick that leaves only them',
    '/games',
  ),
  FF_PUBLIC_GAMES_LOOK: block(
    'Games and a game, the frost of a New Year game on the card and the score',
    '/games',
  ),
  FF_PUBLIC_GAME_SCOREBOARD: block(
    'A game, the score, the halves and what stands out',
    '/games',
  ),
  FF_PUBLIC_GAME_MVP: block(
    'A game, MVP under the score; needs FF_PUBLIC_GAME_SCOREBOARD',
    '/games',
  ),
  FF_PUBLIC_GAME_EVENTS: block('A game, the goals in order', '/games'),
  FF_PUBLIC_GAME_GOAL_CHART: element(
    'A game, the course of the score; needs FF_PUBLIC_GAME_EVENTS',
    '/games',
  ),
  FF_PUBLIC_GAME_GOAL_KINDS: element(
    'A game, the goals by kind; needs FF_PUBLIC_GAME_EVENTS',
    '/games',
  ),
  FF_PUBLIC_GAME_FORECAST: block(
    'A game, the forecast and the real percent',
    '/games',
  ),
  FF_PUBLIC_GAME_DUEL: block(
    'A game, the captains duel; the whole announcement of a game ahead',
    '/games',
  ),
  FF_PUBLIC_GAME_MAP: block('A game, positions on the pitch', '/games'),
  FF_PUBLIC_GAME_SQUADS: block('A game, the squads', '/games'),
  FF_PUBLIC_GAME_PICK_ORDER: element(
    'A game, the number of the pick in the squads',
    '/games',
  ),
  FF_PUBLIC_GAME_FANS: block(
    'A game, the fans; the scarf by a name; the choice of fans in the wizard',
    '/games',
  ),
  FF_PUBLIC_GAME_STORY: block('A game, the story', '/games'),
  FF_PUBLIC_GAME_MEDIA: block(
    'A game, the album of photos and videos under the score',
    '/games',
  ),
  FF_PUBLIC_GAME_COMMENTS: block(
    'A game, the comments; FF_ADMIN_PAGE_COMMENTS checks them',
    '/games',
  ),
  FF_PUBLIC_PLAYERS_PEOPLE: page(
    'Players, people by position; off: the table and the cards of FF_PUBLIC_PLAYERS_RANKING',
    '/players',
  ),
  FF_PUBLIC_PLAYERS_RANKING: page(
    'Players, the content of the page',
    '/players',
  ),
  FF_PUBLIC_PLAYER_SUMMARY: block(
    'A player, the whole look: three numbers, every Saturday, the seasons; off: the header, numbers and charts of the former look',
    '/stats',
  ),
  FF_PUBLIC_PLAYER_HEADER: block('A player, the header', '/stats'),
  FF_PUBLIC_PLAYER_NUMBERS: block('A player, the numbers', '/stats'),
  FF_PUBLIC_PLAYER_MEDIA: block('A player, photo and video', '/stats'),
  FF_PUBLIC_PLAYER_CHARTS: block('A player, the charts', '/stats'),
  FF_PUBLIC_PLAYER_RADAR: element(
    'A player, the radar; needs FF_PUBLIC_PLAYER_CHARTS',
    '/stats',
  ),
  FF_PUBLIC_PLAYER_TEAMS: element(
    'A player, positions and team colours; needs FF_PUBLIC_PLAYER_CHARTS',
    '/stats',
  ),
  FF_PUBLIC_PLAYER_RIVALS: block('A player, rivals and allies', '/stats'),
  FF_PUBLIC_PLAYER_CAPTAIN_TAB: block(
    'A player, the results on the tab Captain',
    '/stats',
  ),
  FF_PUBLIC_PLAYER_CAPTAIN_H2_H: block(
    'A player, head to head on the tab Captain',
    '/stats',
  ),
  FF_PUBLIC_PLAYER_SEASONS: block(
    'A player, the table of the seasons',
    '/stats',
  ),
  FF_PUBLIC_CAPTAINS_DUEL: block(
    'Captains, the whole look: the duel of the next Saturday, who wins more, the head to head',
    '/captains',
  ),
  FF_PUBLIC_CAPTAINS_RANKING: block(
    'Captains, the ranking of the former look; FF_PUBLIC_CAPTAINS_DUEL has its own',
    '/captains',
  ),
  FF_PUBLIC_CAPTAINS_NEXT_DAY: block(
    'Captains, the next pairs; needs FF_PUBLIC_CAPTAINS_TOURNAMENT',
    '/captains',
  ),
  FF_PUBLIC_CAPTAINS_MATRIX: block(
    'Captains, everyone against everyone; needs FF_PUBLIC_CAPTAINS_TOURNAMENT',
    '/captains',
  ),
  FF_PUBLIC_CAPTAINS_TOURNAMENT: block(
    'Captains, the whole tournament; the pairs suggested in the wizard',
    '/captains',
  ),
  FF_PUBLIC_SEASONS_PAGE: block(
    'Seasons, the look before the cards: top three, awards, comparison',
    '/seasons',
  ),
  FF_PUBLIC_SEASONS_CARDS: block('Seasons, every season as a card', '/seasons'),
  FF_PUBLIC_SEASONS_FAME: block(
    'Seasons, the hall of fame; hidden while FF_PUBLIC_SEASONS_CARDS is on',
    '/seasons',
  ),
  FF_PUBLIC_CALENDAR_PAGE: page(
    'Calendar, the content of the page',
    '/calendar',
  ),
  FF_PUBLIC_CALENDAR_EVENTS: block(
    'Calendar, the events of the month',
    '/calendar',
  ),
  FF_PUBLIC_RULES_PAGE: page('Codex, the content of the page', '/rules'),
  FF_PUBLIC_VOTE_PAGE: page('Vote, the content of the page', '/vote'),
  FF_PUBLIC_SUGGEST_PAGE: page(
    'Proposal or complaint, the content of the page',
    '/suggest',
  ),
  FF_PUBLIC_SCORING_PAGE: page(
    'How points work, the content of the page',
    '/scoring',
  ),
  FF_PUBLIC_SCORING_SHORT: block(
    'How points work, the short page; off: the long one in Russian',
    '/scoring',
  ),
  FF_PUBLIC_COMPARE_SYSTEMS: page(
    'Compare systems, the content of the page',
    '/compare/systems',
  ),
  FF_PUBLIC_COMPARE_PEOPLE: page(
    'Compare, the content of the page',
    '/compare',
  ),
  FF_PUBLIC_COMPARE_TOGETHER: block(
    'Compare, games together and against each other',
    '/compare',
  ),
  FF_PUBLIC_COMPARE_BARS: block(
    'Compare, the board with shirts, the summary and the bars',
    '/compare',
  ),
  FF_PUBLIC_COMPARE_RADAR: block(
    'Compare, the radar of two players; needs FF_PUBLIC_COMPARE_TOGETHER',
    '/compare',
  ),
  FF_PUBLIC_MEDIA_MOTION: element(
    'The moving preview of a video: Home, Games, the page of a game',
    '/games',
  ),
  FF_PUBLIC_MEDIA_PAGE: page(
    'Photo and video, the content of the page',
    '/media',
  ),
  FF_PUBLIC_HISTORY_PAGE: page('History, the content of the page', '/history'),
  FF_PUBLIC_PROFILE_ACCOUNT: block('My profile, the own fields', '/profile'),
  FF_PUBLIC_PROFILE_PLAYER: block('My profile, My player', '/profile'),
  FF_PUBLIC_PROFILE_SIGN_IN: block(
    'My profile, the ways to sign in',
    '/profile',
  ),
  FF_PUBLIC_PROFILE_BIRTHDAY: block(
    'My profile, Birthday; only with a linked player',
    '/profile',
  ),
  FF_PUBLIC_PROFILE_BIRTHDAY_CHOICE: block(
    'My profile, Birthday, the choice to hide it; also the note under the date in the card of a player in the admin area',
    '/profile',
  ),
  FF_PUBLIC_PROFILE_PREFERENCES: block(
    'My profile, Preferences: how the pages open',
    '/profile',
  ),
  FF_PUBLIC_PROFILE_PAGE: block(
    'My profile, preferences and my data',
    '/profile',
  ),
  FF_PUBLIC_RELEASES_PAGE: page(
    'Release notes, the content of the page',
    '/releases',
  ),
  FF_PUBLIC_RELEASES_FOR_PEOPLE: block(
    'Release notes, the look What is new: news for people first, by day',
    '/releases',
  ),
  FF_PUBLIC_RELEASES_NEXT: block('Release notes, What is next', '/releases'),
  FF_PUBLIC_STATES_PAGE: page(
    'States, the content of the page; for the developer',
    '/states',
  ),
  FF_PUBLIC_CONNECT_PAGES: page(
    'Connect an account, the content of the page',
    '/connect',
  ),
  FF_ADMIN_PAGE_DASHBOARD: page(
    'Admin, Overview; without it the admin opens Games',
    '/admin',
  ),
  FF_ADMIN_SIDEBAR_COUNTS: unused,
  FF_ADMIN_SIDEBAR_COLLAPSE: element(
    'Admin, the button that narrows the menu',
    '/admin',
  ),
  FF_ADMIN_DASHBOARD_FEED: block(
    'Admin, comments and the log on Overview; needs FF_ADMIN_PAGE_DASHBOARD',
    '/admin',
  ),
  FF_ADMIN_PAGE_GAMES: page(
    'Admin, Games; the button Confirm in the wizard',
    '/admin/games',
  ),
  FF_ADMIN_GAMES_QUEUE: block(
    'Admin, the table of Games by what needs work; Revoke behind the three dots',
    '/admin/games',
  ),
  FF_ADMIN_MISSING: element(
    'Admin, the Saturdays without a game, on Games',
    '/admin/games',
  ),
  FF_ADMIN_PAGE_PROCESS: page(
    'Admin, Process games; the queue icon and the floating note',
    '/admin/process',
  ),
  FF_ADMIN_PAGE_PLAYERS: page(
    'Admin, Players and the card of a player',
    '/admin/players',
  ),
  FF_ADMIN_TODO: element(
    'Admin, the notes To check: the wizard and Games',
    '/admin/games',
  ),
  FF_ADMIN_HISTORY: element(
    'The wizard, Reviewer edits and the question before a change',
    '/admin/games',
  ),
  FF_ADMIN_PAGE_SEASON_CLOSE: page(
    'Admin, Close season; the reminder at the end of a season',
    '/admin/season-close',
  ),
  FF_ADMIN_PAGE_NEW_PLAYER: page(
    'Admin, Add player; without it the old dialog',
    '/admin/players/new',
  ),
  FF_ADMIN_PAGE_CONNECT: page('Admin, Connect accounts', '/admin/connect'),
  FF_ADMIN_PAGE_USERS: page(
    'Admin, Users and access, and the page of an account',
    '/admin/users',
  ),
  FF_ADMIN_PAGE_PERMISSIONS: page(
    'Admin, Roles and permissions',
    '/admin/permissions',
  ),
  FF_ADMIN_PAGE_FEATURES: page(
    'Admin, Feature flags: this page',
    '/admin/features',
  ),
  FF_ADMIN_PAGE_WIZARD: page(
    'The wizard; New game in the menu and every link to a game in the admin',
    '/admin/wizard',
  ),
  FF_ADMIN_PAGE_RELEASES: page('Admin, Releases', '/admin/releases'),
  FF_ADMIN_PAGE_COMMENTS: page('Admin, Comments', '/admin/comments'),
  FF_ADMIN_PAGE_SCHEDULE: page(
    'Admin, Schedule; in the group Games of the menu',
    '/admin/schedule',
  ),
  FF_ADMIN_PAGE_TAGS: page(
    'Admin, Tags; the tags in the card of a player',
    '/admin/tags',
  ),
  FF_ADMIN_MEDIA_VIDEO: element(
    'Videos as files in Photo and video and on the step Media',
    '/admin/media',
  ),
  FF_ADMIN_MEDIA_COMPRESS: element(
    'Photo and video and the step Media: a video straight from a phone; works with FF_ADMIN_MEDIA_VIDEO',
    '/admin/media',
  ),
  FF_ADMIN_WIZARD_MEDIA: element('The wizard, the step Media', '/admin/wizard'),
  FF_PUBLIC_AVATAR_EDIT: element(
    'The photo in My profile and in the card of a player',
    '/profile',
  ),
  FF_ADMIN_WIZARD_TAGS: element(
    'The wizard, the tags on the step Story',
    '/admin/wizard',
  ),
  FF_ADMIN_WIZARD_LIVE_SCORER: element(
    'The wizard, "Live scorer" on the step Goal order',
    '/admin/wizard',
  ),
  FF_ADMIN_WIZARD_FRIENDLY: element(
    'The wizard, the choice of a friendly game on the step Game',
    '/admin/wizard',
  ),
  FF_ADMIN_WIZARD_LOOK: element(
    'The wizard, the look of the game on the step Game',
    '/admin/wizard',
  ),
  FF_ADMIN_WIZARD_SCORE_CHECK: element(
    'The wizard, the score check on the step Statistics',
    '/admin/wizard',
  ),
  FF_ADMIN_PAGE_SERVER: page('Admin, Server', '/admin/server'),
  FF_ADMIN_PAGE_VISITS: page('Admin, Visits', '/admin/visits'),
  FF_ADMIN_PAGE_BACKUPS: page('Admin, Backups', '/admin/backups'),
  FF_ADMIN_PAGE_MEDIA: page('Admin, Photo and video', '/admin/media'),
  FF_PUBLIC_PAGE_GAMES: page('Games, the page and the menu item', '/games'),
  FF_PUBLIC_PAGE_GAME: page(
    'A game; without it the games in the lists are plain text',
    '/games',
  ),
  FF_PUBLIC_PAGE_PLAYERS: page(
    'Players, the page and the menu item',
    '/players',
  ),
  FF_PUBLIC_PAGE_PLAYER: page(
    'A player; without it the names are plain text',
    '/stats',
  ),
  FF_PUBLIC_PAGE_CAPTAINS: page(
    'Captains, the page and the menu item',
    '/captains',
  ),
  FF_PUBLIC_PAGE_COMPARE: page(
    'Compare, the page, the menu item and the buttons Compare',
    '/compare',
  ),
  FF_PUBLIC_PAGE_COMPARE_SYSTEMS: page(
    'Compare systems, the page; opened from How points work',
    '/compare/systems',
  ),
  FF_PUBLIC_PAGE_SEASONS: page(
    'Seasons, the page and the menu item',
    '/seasons',
  ),
  FF_PUBLIC_PAGE_CALENDAR: page(
    'Calendar, the page and the menu item',
    '/calendar',
  ),
  FF_PUBLIC_PAGE_HISTORY: page(
    'History, the page and the link in the footer',
    '/history',
  ),
  FF_PUBLIC_PAGE_PRIVACY: page(
    'Privacy, the page and the links from the registration and the footer',
    '/privacy',
  ),
  FF_PUBLIC_PAGE_RELEASES: page(
    'Release notes, the page and the menu item',
    '/releases',
  ),
  FF_PUBLIC_PAGE_STATES: page('States, the page; for the developer', '/states'),
  FF_PUBLIC_PAGE_TAGS: page(
    'Tags, the page and the menu item; the tags of a game and a player',
    '/tags',
  ),
  FF_PUBLIC_PAGE_MEDIA: page(
    'Photo and video, the page, the menu item and the links All photos',
    '/media',
  ),
  FF_PUBLIC_PAGE_STATS: page(
    'Statistics, the page and the menu item',
    '/stats',
  ),
  FF_PUBLIC_STATS_LEADERS: block(
    'Statistics, the row of settings, the leaders and the short list',
    '/stats',
  ),
  FF_PUBLIC_STATS_STRENGTH: element(
    'Statistics, the columns Strength; a paragraph in How points work',
    '/stats',
  ),
  FF_PUBLIC_PAGE_RULES: page('Codex, the page and the tab in Rules', '/rules'),
  FF_PUBLIC_PAGE_VOTE: page('Vote, the page and the menu item', '/vote'),
  FF_PUBLIC_PAGE_SUGGEST: page(
    'Proposal or complaint, the page and the button in Codex',
    '/suggest',
  ),
  FF_PUBLIC_PAGE_SCORING: page(
    'How points work, the page and the tab in Rules',
    '/scoring',
  ),
  FF_PUBLIC_PAGE_SYMBOLS: page(
    'Symbols, the page and the tab in Rules',
    '/rules/symbols',
  ),
  FF_PUBLIC_PAGE_PROFILE: page(
    'My profile, the page and the item under the avatar',
    '/profile',
  ),
  FF_PUBLIC_PAGE_CONNECT: page(
    'Connect an account; the invitation links; a line on Sign in',
    '/connect',
  ),
  FF_ADMIN_PAGE_CLAIMS: page('Admin, Player claims', '/admin/claims'),
  FF_PUBLIC_PROFILE_CLAIM: element(
    'My profile, This is me; needs FF_PUBLIC_PROFILE_PLAYER',
    '/profile',
  ),
  FF_PUBLIC_PAGE_REGISTER: page(
    'Registration after Google; no link, the server opens it',
  ),
  FF_PUBLIC_SIGN_IN_REQUEST: block(
    'Sign in, the request for access; the tab Requests in Users',
    '/sign-in',
  ),
};

/** The flags that must be on together with this one: they open the same page. */
export function partnersOf(key: FeatureKey): FeatureKey[] {
  const pages: readonly (readonly FeatureKey[])[] = Object.values(PAGE_FLAGS);
  return [...new Set(pages.filter(flags => flags.includes(key)).flat())].filter(
    other => other !== key,
  );
}
