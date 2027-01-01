/**
 * The feature flags: `FF_PUBLIC_<NAME>` for the site, `FF_ADMIN_<NAME>` for the admin area, a whole
 * page is `..._PAGE_<NAME>` (S10.217, docs/design/feature-flags.md).
 * Who sees a feature is kept in the database and changed on the site (S10.171, ADR 0038). The
 * values at the end of this file only start a new flag, and stand in for a database that is silent.
 *
 * `dummy: true` - the block shows DUMMY data (made up in `@shared/dummy`).
 */
export interface FeatureMeta {
  readonly dummy: boolean;
  readonly needs: string;
}

const dummy = (needs: string): FeatureMeta => ({ dummy: true, needs });
const live = (needs = ''): FeatureMeta => ({ dummy: false, needs });

export const FEATURE_CATALOG = {
  // ---- shell
  FF_PUBLIC_SHELL_SEARCH: dummy(
    'Search of players and games: PlayersStore + GamesStore',
  ),
  FF_PUBLIC_SHELL_THEME_SWITCH: live(
    'Light, Dark or Auto: the switch of the theme (S10.50); off: everybody has the dark one',
  ),
  FF_PUBLIC_SHELL_LANGUAGE: live(
    'Russian and Latvian beside English (S10.202); off: everybody reads English',
  ),
  FF_PUBLIC_SHELL_FOOTER: live(
    'Menu, contacts, socials, original articles (S10.174)',
  ),
  FF_PUBLIC_SHELL_INSTALL: live(
    'The site as an application: a button, or how to do it on the phone (S10.240)',
  ),
  FF_PUBLIC_SHELL_MENU_MORE: live(
    'The menu: main pages, the rest under More, a bar at the bottom of a phone (S10.191); off: the long list',
  ),
  FF_PUBLIC_SHELL_VISITS: live(
    'POST /visits: counts the opened sections and the time in them, without people (S9.4)',
  ),
  FF_PUBLIC_SHELL_RELEASE_LINK: live('Link to the release notes (S10.51)'),
  FF_PUBLIC_SHELL_BETA_WELCOME: live(
    'The window of the first visit: the site is a beta, the pages that are on (S10.173)',
  ),

  // ---- design features (docs/design/flip-board-and-ribbon.md)
  FF_PUBLIC_DESIGN_FLIP_BOARD: live(
    'Split-flap digits of the score and the countdown',
  ),
  FF_PUBLIC_DESIGN_SEASON_RIBBON: live(
    'GamesStore: every Saturday of the season',
  ),
  FF_PUBLIC_DESIGN_PERSON_NAME_TIP: live(
    'The tooltip Name «Nickname» Surname over a shown name (S10.154)',
  ),

  // ---- home
  FF_PUBLIC_HOME_LAYOUT: live(
    'The whole look: last game, captains of Saturday, season, leaders (S10.199)',
  ),
  FF_PUBLIC_HOME_NEXT_GAME: dummy(
    'Date and countdown are real; captains of the day, head to head, RSVP are not',
  ),
  FF_PUBLIC_HOME_LAST_GAME: live('GamesStore: last published game'),
  FF_PUBLIC_HOME_KPIS: live('Games and players of the season'),
  FF_PUBLIC_HOME_TOP_SEASON: live('PlayersStatsStore ranking'),
  FF_PUBLIC_HOME_HOT: dummy('Records and streaks feed (domain)'),
  FF_PUBLIC_HOME_FORM: live('Goals per game and wins by team from the games'),
  FF_PUBLIC_HOME_ON_THIS_DAY: dummy(
    'Games and photos of past years on this date',
  ),
  FF_PUBLIC_HOME_BIRTHDAYS: live(
    'GET /players/birthdays: everybody but who hides it (S10.180, S10.234)',
  ),
  FF_PUBLIC_HOME_MINI_CALENDAR: live(
    'Saturdays from the games; skipped weeks need S10.18',
  ),
  FF_PUBLIC_HOME_VOTE: dummy('Votes (S10.35)'),
  FF_PUBLIC_HOME_CAPTAINS: live('Record as captain from the metadata'),
  FF_PUBLIC_HOME_PLAYER_FOCUS: dummy(
    'Player of the week: biggest rise in the table',
  ),
  FF_PUBLIC_HOME_PHOTOS: live('The newest photos of the album (S15.11)'),
  FF_PUBLIC_HOME_COVERS: live(
    'GET /media/covers: the preview of the last games (S15.21)',
  ),
  FF_PUBLIC_HOME_COMMENTS: dummy('Comments (S10.22)'),
  FF_PUBLIC_HOME_LATEST_GAMES: live('GamesStore'),
  FF_PUBLIC_HOME_EXPLORE: live(),
  FF_PUBLIC_HOME_JOIN: live(),

  // ---- games
  FF_PUBLIC_GAMES_LIST: live(
    'GameService.findPublished: portions of 10 newest first, MVP and medal filters (S10.102)',
  ),
  FF_PUBLIC_GAMES_VIEWS: live(
    'Posters, the season and the course of each game next to the table (S10.181)',
  ),
  FF_PUBLIC_GAMES_LADDER: live(
    'The course of a game as a line of the score of each team (S10.220)',
  ),
  FF_PUBLIC_GAMES_COVERS: live(
    'GET /media/covers: the preview of each game on its poster (S15.21)',
  ),
  FF_PUBLIC_GAMES_FRIENDLY: live(
    'GET /games?kind=all: the friendly games in Games, their pages and the line of a player (S10.228)',
  ),
  FF_PUBLIC_GAMES_LOOK: live(
    'The look of a game on its card and page: frost of a New Year game (S10.230)',
  ),
  FF_PUBLIC_GAMES_UPSETS: live(
    'GET /games?upsets=1: the mark of an unexpected win and the tick for them alone (S10.238)',
  ),
  FF_PUBLIC_GAME_SCOREBOARD: live(
    'GamesStore: score, captains and the score of each half (S10.104)',
  ),
  FF_PUBLIC_GAME_MVP: live('GamesStore: metadata.mvpListIds'),
  FF_PUBLIC_GAME_EVENTS: live(
    'The goals in order, by halves when the half-time is known (S10.27, S10.104)',
  ),
  FF_PUBLIC_GAME_GOAL_CHART: live(
    'The course of the score from the order of the goals (S10.150)',
  ),
  FF_PUBLIC_GAME_GOAL_KINDS: live(
    'The goals by kind of each team from the statistics (S10.150)',
  ),
  FF_PUBLIC_GAME_FORECAST: live(
    'The expected and the real percent of the teams from metadata.forecast (S10.149)',
  ),
  FF_PUBLIC_GAME_DUEL: live(
    'The captains face to face, the announcement of a game ahead: GET /games/duel (S10.149)',
  ),
  FF_PUBLIC_GAME_MAP: dummy('Positions on the pitch (S10.38)'),
  FF_PUBLIC_GAME_SQUADS: live(
    'GamesStore + PlayersStore: team colours, G+A, medals, transfers, injuries',
  ),
  FF_PUBLIC_GAME_PICK_ORDER: live(
    'The squads in the order of the draft with the number of the pick (S10.139)',
  ),
  FF_PUBLIC_MEMORIAL_RIBBON: live(
    'The black ribbon at the picture of a person who died, without one at the name (S8.32)',
  ),
  FF_PUBLIC_GAME_FANS: live(
    'GamesStore: fans, people with the FAN mark (S10.141)',
  ),
  FF_PUBLIC_GAME_STORY: live('GamesStore: description'),
  FF_PUBLIC_GAME_MEDIA: live(
    'MediaService: the album of the game under the score (S10.19, S15.21)',
  ),
  FF_PUBLIC_GAME_COMMENTS: live(
    'CommentsService: approved comments and the form (S10.22)',
  ),

  // ---- players, captains
  FF_PUBLIC_PLAYERS_PEOPLE: live(
    'The whole look of Players from GET /stats/players (S10.198)',
  ),
  FF_PUBLIC_PLAYERS_RANKING: live(
    'Ranking by season and system (PlayersStatsStore), the shift of the place from GET /stats/players (S10.57)',
  ),
  FF_PUBLIC_PLAYER_SUMMARY: live(
    'The whole look of a player from the metadata, GET /stats/players/:id/games and /profile (S10.192)',
  ),
  FF_PUBLIC_PLAYER_HEADER: live('PlayersStatsStore'),
  FF_PUBLIC_PLAYER_NUMBERS: live('PlayersStatsStore'),
  FF_PUBLIC_PLAYER_MEDIA: live('MediaService: photos of the player (S10.19)'),
  FF_PUBLIC_PLAYER_CHARTS: live(
    'Points per game and Saturdays from GET /stats/players/:id/games (S10.163), form and sources of points from the metadata',
  ),
  FF_PUBLIC_PLAYER_RADAR: live(
    'Six axes against the league from GET /stats/players/:id/profile (S10.58)',
  ),
  FF_PUBLIC_PLAYER_TEAMS: live(
    'Starting positions and wins by team colour from GET /stats/players/:id/profile (S10.58)',
  ),
  FF_PUBLIC_PLAYER_RIVALS: live(
    'Opponents and allies from GET /stats/players/:id/profile (S10.58)',
  ),
  FF_PUBLIC_PLAYER_CAPTAIN_TAB: live('Results as captain by season'),
  FF_PUBLIC_PLAYER_CAPTAIN_H2_H: dummy(
    'Head to head of captains and first picks (S10.5)',
  ),
  FF_PUBLIC_PLAYER_SEASONS: live('Statistics by season'),
  FF_PUBLIC_CAPTAINS_DUEL: live(
    'Captains: the duel of the next Saturday, the bars of wins, the head to head (S10.190)',
  ),
  FF_PUBLIC_CAPTAINS_RANKING: live(
    'Record as captain from the player metadata',
  ),
  FF_PUBLIC_CAPTAINS_NEXT_DAY: live(
    'Next pairs of the captains tournament and the final series (S10.136)',
  ),
  FF_PUBLIC_CAPTAINS_MATRIX: live(
    'Everyone against everyone of the regular stage, from the games (S10.136)',
  ),
  FF_PUBLIC_CAPTAINS_TOURNAMENT: live(
    'Captains tournament (S10.136): the page Captains and the suggestions of the match wizard',
  ),

  // ---- league pages
  FF_PUBLIC_SEASONS_PAGE: live(
    'Top three, awards, seasons compared from the metadata',
  ),
  FF_PUBLIC_SEASONS_CARDS: live(
    'Every season as a card: the best, the games, which draft won more often (GET /stats/seasons, S10.193); off: one season and a table',
  ),
  FF_PUBLIC_SEASONS_FAME: dummy(
    'Wins by colour and records since 1980 (S10.4)',
  ),
  FF_PUBLIC_CALENDAR_PAGE: live(
    'Played games from GamesStore, skipped weeks and the subscription from the server (S10.185)',
  ),
  FF_PUBLIC_CALENDAR_EVENTS: dummy(
    'Birthdays (S10.44), ends of votes (S10.35)',
  ),
  FF_PUBLIC_RULES_PAGE: live(
    'Codex: the owner text of the rules for S26/27; history of changes later (S10.35)',
  ),
  FF_PUBLIC_VOTE_PAGE: dummy('Votes (S10.35)'),
  FF_PUBLIC_SUGGEST_PAGE: dummy('Anonymous proposals (S10.37)'),
  FF_PUBLIC_SCORING_PAGE: live(
    'Texts from GLOSSARY.md, numbers from @sfl/domain',
  ),
  FF_PUBLIC_SCORING_SHORT: live(
    'Five numbers and an example from a game, all counted by @sfl/domain (S10.196)',
  ),
  FF_PUBLIC_COMPARE_SYSTEMS: live('Scoring systems table from @sfl/domain'),
  FF_PUBLIC_COMPARE_PEOPLE: live('Numbers and form from PlayersStatsStore'),
  FF_PUBLIC_COMPARE_TOGETHER: live(
    'Meetings, games in one team and the captains from GET /stats/compare (S10.59)',
  ),
  FF_PUBLIC_COMPARE_BARS: live(
    'Board with shirts, a summary and paired bars; off: the table (S10.194)',
  ),
  FF_PUBLIC_COMPARE_RADAR: live(
    'The style of play of both on one radar, from GET /stats/compare (S10.223)',
  ),
  FF_PUBLIC_MEDIA_MOTION: live(
    'Some seconds of a video move on the card of a game (S15.22)',
  ),
  FF_PUBLIC_MEDIA_PAGE: live('MediaService: photos of the league (S10.23)'),
  FF_PUBLIC_HISTORY_PAGE: dummy('History written by the owner (S10.24)'),
  FF_PUBLIC_PROFILE_ACCOUNT: live(
    'GET/PATCH /me: own fields, Google data read-only (S10.90)',
  ),
  FF_PUBLIC_PROFILE_PLAYER: live('GET /me: the linked player (S10.90)'),
  FF_PUBLIC_PROFILE_SIGN_IN: live('GET /me: accounts of services (S10.90)'),
  FF_PUBLIC_PROFILE_BIRTHDAY: live(
    'GET/PUT /me/birthday: the own date and who is told (S10.180)',
  ),
  FF_PUBLIC_PROFILE_BIRTHDAY_CHOICE: live(
    'The choice to hide the birthday, or show it with the age (S10.234); off: the date only',
  ),
  FF_PUBLIC_PROFILE_PREFERENCES: live(
    'PATCH /me/preferences: how the pages open for me (S10.169)',
  ),
  FF_PUBLIC_PROFILE_PAGE: dummy('My data: the export (S10.33)'),
  FF_PUBLIC_RELEASES_PAGE: live('Release notes from docs/releases (S10.51)'),
  FF_PUBLIC_RELEASES_FOR_PEOPLE: live(
    'What is new: news for people by day, the rest folded (S10.195); off: the list of every change',
  ),
  FF_PUBLIC_RELEASES_NEXT: live(
    'Plan from docs/releases/ROADMAP.md and the backlog (S10.51)',
  ),
  FF_PUBLIC_STATES_PAGE: live(),

  // ---- connect
  FF_PUBLIC_CONNECT_PAGES: dummy('One-day connect links (S8.13)'),

  // ---- admin
  FF_ADMIN_PAGE_DASHBOARD: live('Drafts and unlinked players are real'),
  FF_ADMIN_SIDEBAR_COUNTS: dummy(
    'Counters of the queue, links, comments, releases',
  ),
  FF_ADMIN_SIDEBAR_COLLAPSE: live(
    'The admin menu narrows to a rail of icons, kept in the browser (S10.134)',
  ),
  FF_ADMIN_DASHBOARD_FEED: live(
    'Comments, votes and the action log (S10.22, S10.35)',
  ),
  FF_ADMIN_PAGE_GAMES: live(
    'GameService: confirm, take back, revoke (S10.35); Confirm in the wizard (S10.142)',
  ),
  FF_ADMIN_GAMES_QUEUE: live(
    'The games of the season with what needs work first; off is the former table (S10.197)',
  ),
  FF_ADMIN_MISSING: live(
    'GET /games/missing: past Saturdays without a game, badge and list',
  ),
  FF_ADMIN_PAGE_PROCESS: live(
    'GET /games/queue: the queue of old games, the step Note and the floating note (S10.40)',
  ),
  FF_ADMIN_PAGE_PLAYERS: live(
    'The players with views, position, captain, account and status, and the card of a player (S10.106, S10.184)',
  ),
  FF_ADMIN_TODO: live(
    'To-do list of a game in the wizard; open items stop the confirmation (S10.99)',
  ),
  FF_ADMIN_HISTORY: live(
    'GET /games/:id/history: Reviewer edits in "To check", the question before a change of a game on review (S10.158)',
  ),
  FF_ADMIN_PAGE_SEASON_CLOSE: live(
    'Close season: the list of tasks when a season is over, the kept results (S10.140)',
  ),
  FF_ADMIN_PAGE_NEW_PLAYER: live(
    'Add player: a page of its own, the player and the person (S10.106)',
  ),
  FF_ADMIN_PAGE_CONNECT: live(
    'Links by Google (S8.13); login, QR, bulk: S10.48',
  ),
  FF_ADMIN_PAGE_USERS: live('Roles of users (S8.9)'),
  FF_ADMIN_PAGE_PERMISSIONS: live(
    'Roles and permissions: the threshold of each action (S8.28)',
  ),
  FF_ADMIN_PAGE_FEATURES: live(
    'This page: what is on and who sees it (S8.29, S10.208)',
  ),
  FF_ADMIN_PAGE_WIZARD: live(
    'The wizard of a game: a new game and a saved one (S10.217)',
  ),
  FF_ADMIN_PAGE_RELEASES: dummy('Technical releases (S10.51)'),
  FF_ADMIN_PAGE_COMMENTS: live('Moderation queue of comments (S10.22)'),
  FF_ADMIN_PAGE_SCHEDULE: live(
    'Every Saturday of the season, a skipped week with its reason (S10.32)',
  ),
  FF_ADMIN_PAGE_TAGS: live('Rename, merge and delete tags (S14.6)'),
  FF_ADMIN_MEDIA_VIDEO: live('Upload of compressed videos as files (S15.20)'),
  FF_ADMIN_MEDIA_COMPRESS: live(
    'A video of a phone is compressed in the browser before the upload (S15.25)',
  ),
  FF_ADMIN_WIZARD_MEDIA: live('The step Media of the wizard (S15.8)'),
  FF_PUBLIC_AVATAR_EDIT: live(
    'Photos of people: the admin and the profile (S15.4)',
  ),
  FF_ADMIN_WIZARD_TAGS: live('Tags of the game on the step Story (S14.3)'),
  FF_ADMIN_WIZARD_LIVE_SCORER: live(
    '"Live scorer" on the step Goal order: a goal at a time during the game (S10.224)',
  ),
  FF_ADMIN_WIZARD_FRIENDLY: live(
    'POST /games with the kind: a friendly game, any day, published by one person (S10.228)',
  ),
  FF_ADMIN_WIZARD_LOOK: live(
    'The look of the game on the step Game: plain or New Year (S10.230)',
  ),
  FF_ADMIN_WIZARD_SCORE_CHECK: live(
    'The final score against the statistics on the step Statistics (S10.85)',
  ),
  FF_ADMIN_PAGE_SERVER: live(
    'Disk, memory and processor of the server, the space for the archive (S9.3)',
  ),
  FF_ADMIN_PAGE_VISITS: live(
    'GET /visits: which sections are opened and for how long (S9.4)',
  ),
  FF_ADMIN_PAGE_BACKUPS: live(
    'Dumps of the database: make, check and download (S6.12)',
  ),
  FF_ADMIN_PAGE_MEDIA: live(
    'Upload, caption, links to a game and a player (S10.19)',
  ),

  // ---- shell (added with the environments)

  // ---- pages: the route, the item of the menu and the link of the footer (one flag each)
  FF_PUBLIC_PAGE_GAMES: live('Games list'),
  FF_PUBLIC_PAGE_GAME: live('One game'),
  FF_PUBLIC_PAGE_PLAYERS: live('Players ranking'),
  FF_PUBLIC_PAGE_PLAYER: live('One player'),
  FF_PUBLIC_PAGE_CAPTAINS: live('Captains'),
  FF_PUBLIC_PAGE_COMPARE: live('Compare players'),
  FF_PUBLIC_PAGE_COMPARE_SYSTEMS: live('Compare scoring systems'),
  FF_PUBLIC_PAGE_SEASONS: live('Seasons'),
  FF_PUBLIC_PAGE_CALENDAR: live('Calendar'),
  FF_PUBLIC_PAGE_HISTORY: live('History'),
  FF_PUBLIC_PAGE_PRIVACY: live('Privacy'),
  FF_PUBLIC_PAGE_RELEASES: live('Release notes'),
  FF_PUBLIC_PAGE_STATES: live('States of the interface'),
  FF_PUBLIC_PAGE_TAGS: live(
    'The map of the tags and the page of a tag (S14.5)',
  ),
  FF_PUBLIC_PAGE_MEDIA: live('Photo and video'),
  FF_PUBLIC_PAGE_STATS: live(
    'Statistics: season, career and a period, both systems (S10.30)',
  ),
  FF_PUBLIC_STATS_LEADERS: live(
    'Statistics: one row of settings, the leaders and the short list (S10.189)',
  ),
  FF_PUBLIC_STATS_STRENGTH: live(
    'Strength of a player in STATS: the period and the career (S10.152)',
  ),
  FF_PUBLIC_PAGE_RULES: live('Codex: the rules of the game'),
  FF_PUBLIC_PAGE_VOTE: live('Votes'),
  FF_PUBLIC_PAGE_SUGGEST: live('Proposal or complaint'),
  FF_PUBLIC_PAGE_SCORING: live('How points work'),
  FF_PUBLIC_PAGE_SYMBOLS: live('Symbols: every icon and mark of the site'),
  FF_PUBLIC_PAGE_PROFILE: live('My profile'),
  FF_PUBLIC_NOTIFICATIONS: live(
    'The bell with the unread and the page of the notifications (S10.159)',
  ),
  FF_PUBLIC_PAGE_CONNECT: live('Connect an account'),
  FF_ADMIN_PAGE_CLAIMS: live(
    '"This is me" claims: the queue of the staff (S10.91)',
  ),
  FF_PUBLIC_PROFILE_CLAIM: live('"This is me" in the profile (S10.91)'),
  FF_PUBLIC_PAGE_REGISTER: live(
    'Registration after Google (S8.20); the server switch REGISTRATION_OPEN decides',
  ),
  FF_PUBLIC_SIGN_IN_REQUEST: live(
    'Request for access under Continue with Google, queue in Users (S8.26)',
  ),
} as const satisfies Record<string, FeatureMeta>;

export type FeatureKey = keyof typeof FEATURE_CATALOG;
export const FEATURE_KEYS = Object.keys(FEATURE_CATALOG) as FeatureKey[];

/** What a flag starts with on prod. Turning it here later changes nothing: the site does. */
export const PROD_FEATURES: Readonly<Record<FeatureKey, boolean>> = {
  FF_PUBLIC_SHELL_SEARCH: false,
  FF_PUBLIC_SHELL_THEME_SWITCH: true,
  FF_PUBLIC_SHELL_LANGUAGE: false,
  FF_PUBLIC_SHELL_FOOTER: true,
  FF_PUBLIC_SHELL_INSTALL: true,
  FF_PUBLIC_SHELL_MENU_MORE: true,
  FF_PUBLIC_SHELL_VISITS: false,
  FF_PUBLIC_SHELL_RELEASE_LINK: false,
  FF_PUBLIC_SHELL_BETA_WELCOME: true,
  FF_PUBLIC_DESIGN_FLIP_BOARD: false,
  FF_PUBLIC_DESIGN_SEASON_RIBBON: false,
  FF_PUBLIC_DESIGN_PERSON_NAME_TIP: true,
  FF_PUBLIC_HOME_LAYOUT: true,
  FF_PUBLIC_HOME_NEXT_GAME: false,
  FF_PUBLIC_HOME_LAST_GAME: false,
  FF_PUBLIC_HOME_KPIS: false,
  FF_PUBLIC_HOME_TOP_SEASON: false,
  FF_PUBLIC_HOME_HOT: false,
  FF_PUBLIC_HOME_FORM: false,
  FF_PUBLIC_HOME_ON_THIS_DAY: false,
  FF_PUBLIC_HOME_BIRTHDAYS: true,
  FF_PUBLIC_HOME_MINI_CALENDAR: false,
  FF_PUBLIC_HOME_VOTE: false,
  FF_PUBLIC_HOME_CAPTAINS: false,
  FF_PUBLIC_HOME_PLAYER_FOCUS: false,
  FF_PUBLIC_HOME_PHOTOS: false,
  FF_PUBLIC_HOME_COVERS: true,
  FF_PUBLIC_HOME_COMMENTS: false,
  FF_PUBLIC_HOME_LATEST_GAMES: false,
  FF_PUBLIC_HOME_EXPLORE: false,
  FF_PUBLIC_HOME_JOIN: false,
  FF_PUBLIC_GAMES_LIST: true,
  FF_PUBLIC_GAMES_VIEWS: true,
  FF_PUBLIC_GAMES_LADDER: true,
  FF_PUBLIC_GAMES_COVERS: true,
  FF_PUBLIC_GAMES_FRIENDLY: true,
  FF_PUBLIC_GAMES_LOOK: true,
  FF_PUBLIC_GAMES_UPSETS: false,
  FF_PUBLIC_GAME_SCOREBOARD: true,
  FF_PUBLIC_GAME_MVP: true,
  FF_PUBLIC_GAME_EVENTS: true,
  FF_PUBLIC_GAME_GOAL_CHART: true,
  FF_PUBLIC_GAME_GOAL_KINDS: true,
  FF_PUBLIC_GAME_FORECAST: false,
  FF_PUBLIC_GAME_DUEL: false,
  FF_PUBLIC_GAME_MAP: false,
  FF_PUBLIC_GAME_SQUADS: true,
  FF_PUBLIC_GAME_PICK_ORDER: true,
  FF_PUBLIC_GAME_FANS: true,
  FF_PUBLIC_MEMORIAL_RIBBON: false,
  FF_PUBLIC_GAME_STORY: true,
  FF_PUBLIC_GAME_MEDIA: false,
  FF_PUBLIC_GAME_COMMENTS: true,
  FF_PUBLIC_PLAYERS_PEOPLE: true,
  FF_PUBLIC_PLAYERS_RANKING: false,
  FF_PUBLIC_PLAYER_SUMMARY: true,
  FF_PUBLIC_PLAYER_HEADER: true,
  FF_PUBLIC_PLAYER_NUMBERS: true,
  FF_PUBLIC_PLAYER_MEDIA: false,
  FF_PUBLIC_PLAYER_CHARTS: true,
  FF_PUBLIC_PLAYER_RADAR: true,
  FF_PUBLIC_PLAYER_TEAMS: true,
  FF_PUBLIC_PLAYER_RIVALS: true,
  FF_PUBLIC_PLAYER_CAPTAIN_TAB: true,
  FF_PUBLIC_PLAYER_CAPTAIN_H2_H: false,
  FF_PUBLIC_PLAYER_SEASONS: true,
  FF_PUBLIC_CAPTAINS_DUEL: true,
  FF_PUBLIC_CAPTAINS_RANKING: false,
  FF_PUBLIC_CAPTAINS_NEXT_DAY: true,
  FF_PUBLIC_CAPTAINS_MATRIX: true,
  FF_PUBLIC_CAPTAINS_TOURNAMENT: true,
  FF_PUBLIC_SEASONS_PAGE: false,
  FF_PUBLIC_SEASONS_CARDS: true,
  FF_PUBLIC_SEASONS_FAME: false,
  FF_PUBLIC_CALENDAR_PAGE: false,
  FF_PUBLIC_CALENDAR_EVENTS: false,
  FF_PUBLIC_RULES_PAGE: true,
  FF_PUBLIC_VOTE_PAGE: false,
  FF_PUBLIC_SUGGEST_PAGE: false,
  FF_PUBLIC_SCORING_PAGE: true,
  FF_PUBLIC_SCORING_SHORT: true,
  FF_PUBLIC_COMPARE_SYSTEMS: true,
  FF_PUBLIC_COMPARE_PEOPLE: false,
  FF_PUBLIC_COMPARE_TOGETHER: true,
  FF_PUBLIC_COMPARE_BARS: true,
  FF_PUBLIC_COMPARE_RADAR: true,
  FF_PUBLIC_MEDIA_MOTION: true,
  FF_PUBLIC_MEDIA_PAGE: false,
  FF_PUBLIC_HISTORY_PAGE: false,
  FF_PUBLIC_PROFILE_ACCOUNT: true,
  FF_PUBLIC_PROFILE_PLAYER: true,
  FF_PUBLIC_PROFILE_SIGN_IN: true,
  FF_PUBLIC_PROFILE_BIRTHDAY: true,
  FF_PUBLIC_PROFILE_BIRTHDAY_CHOICE: false,
  FF_PUBLIC_PROFILE_PREFERENCES: true,
  FF_PUBLIC_PROFILE_PAGE: false,
  FF_PUBLIC_RELEASES_PAGE: true,
  FF_PUBLIC_RELEASES_FOR_PEOPLE: true,
  FF_PUBLIC_RELEASES_NEXT: true,
  FF_PUBLIC_STATES_PAGE: false,
  FF_PUBLIC_CONNECT_PAGES: false,
  FF_ADMIN_PAGE_DASHBOARD: false,
  FF_ADMIN_SIDEBAR_COUNTS: false,
  FF_ADMIN_SIDEBAR_COLLAPSE: true,
  FF_ADMIN_DASHBOARD_FEED: false,
  FF_ADMIN_PAGE_GAMES: true,
  FF_ADMIN_GAMES_QUEUE: true,
  FF_ADMIN_MISSING: true,
  FF_ADMIN_PAGE_PROCESS: false,
  FF_ADMIN_PAGE_PLAYERS: true,
  FF_ADMIN_TODO: true,
  FF_ADMIN_HISTORY: false,
  FF_ADMIN_PAGE_SEASON_CLOSE: true,
  FF_ADMIN_PAGE_NEW_PLAYER: true,
  FF_ADMIN_PAGE_CONNECT: false,
  FF_ADMIN_PAGE_USERS: true,
  FF_ADMIN_PAGE_PERMISSIONS: true,
  FF_ADMIN_PAGE_FEATURES: true,
  FF_ADMIN_PAGE_WIZARD: true,
  FF_ADMIN_PAGE_RELEASES: false,
  FF_ADMIN_PAGE_COMMENTS: true,
  FF_ADMIN_PAGE_SCHEDULE: false,
  FF_ADMIN_PAGE_TAGS: true,
  FF_ADMIN_MEDIA_VIDEO: false,
  FF_ADMIN_MEDIA_COMPRESS: false,
  FF_ADMIN_WIZARD_MEDIA: true,
  FF_PUBLIC_AVATAR_EDIT: true,
  FF_ADMIN_WIZARD_TAGS: true,
  FF_ADMIN_WIZARD_LIVE_SCORER: false,
  FF_ADMIN_WIZARD_FRIENDLY: true,
  FF_ADMIN_WIZARD_LOOK: true,
  FF_ADMIN_WIZARD_SCORE_CHECK: false,
  FF_ADMIN_PAGE_SERVER: true,
  FF_ADMIN_PAGE_VISITS: true,
  FF_ADMIN_PAGE_BACKUPS: true,
  FF_ADMIN_PAGE_MEDIA: true,
  FF_PUBLIC_PAGE_GAMES: true,
  FF_PUBLIC_PAGE_GAME: true,
  FF_PUBLIC_PAGE_PLAYERS: false,
  FF_PUBLIC_PAGE_PLAYER: true,
  FF_PUBLIC_PAGE_CAPTAINS: true,
  FF_PUBLIC_PAGE_COMPARE: false,
  FF_PUBLIC_PAGE_COMPARE_SYSTEMS: true,
  FF_PUBLIC_PAGE_SEASONS: false,
  FF_PUBLIC_PAGE_CALENDAR: false,
  FF_PUBLIC_PAGE_HISTORY: false,
  FF_PUBLIC_PAGE_PRIVACY: false,
  FF_PUBLIC_PAGE_RELEASES: true,
  FF_PUBLIC_PAGE_STATES: false,
  FF_PUBLIC_PAGE_TAGS: false,
  FF_PUBLIC_PAGE_MEDIA: false,
  FF_PUBLIC_PAGE_STATS: true,
  FF_PUBLIC_STATS_LEADERS: true,
  FF_PUBLIC_STATS_STRENGTH: true,
  FF_PUBLIC_PAGE_RULES: true,
  FF_PUBLIC_PAGE_VOTE: false,
  FF_PUBLIC_PAGE_SUGGEST: false,
  FF_PUBLIC_PAGE_SCORING: true,
  FF_PUBLIC_PAGE_SYMBOLS: true,
  FF_PUBLIC_PAGE_PROFILE: true,
  FF_PUBLIC_NOTIFICATIONS: false,
  FF_ADMIN_PAGE_CLAIMS: true,
  FF_PUBLIC_PROFILE_CLAIM: true,
  FF_PUBLIC_PAGE_REGISTER: true,
  FF_PUBLIC_SIGN_IN_REQUEST: true,
  FF_PUBLIC_PAGE_CONNECT: false,
};

/** The same for the local development. */
export const DEV_FEATURES: Readonly<Record<FeatureKey, boolean>> = {
  FF_PUBLIC_SHELL_SEARCH: false,
  FF_PUBLIC_SHELL_THEME_SWITCH: true,
  FF_PUBLIC_SHELL_LANGUAGE: false,
  FF_PUBLIC_SHELL_FOOTER: true,
  FF_PUBLIC_SHELL_INSTALL: true,
  FF_PUBLIC_SHELL_MENU_MORE: true,
  FF_PUBLIC_SHELL_VISITS: true,
  FF_PUBLIC_SHELL_RELEASE_LINK: false,
  FF_PUBLIC_SHELL_BETA_WELCOME: true,
  FF_PUBLIC_DESIGN_FLIP_BOARD: false,
  FF_PUBLIC_DESIGN_SEASON_RIBBON: false,
  FF_PUBLIC_DESIGN_PERSON_NAME_TIP: true,
  FF_PUBLIC_HOME_LAYOUT: true,
  FF_PUBLIC_HOME_NEXT_GAME: false,
  FF_PUBLIC_HOME_LAST_GAME: false,
  FF_PUBLIC_HOME_KPIS: false,
  FF_PUBLIC_HOME_TOP_SEASON: false,
  FF_PUBLIC_HOME_HOT: false,
  FF_PUBLIC_HOME_FORM: false,
  FF_PUBLIC_HOME_ON_THIS_DAY: false,
  FF_PUBLIC_HOME_BIRTHDAYS: true,
  FF_PUBLIC_HOME_MINI_CALENDAR: false,
  FF_PUBLIC_HOME_VOTE: false,
  FF_PUBLIC_HOME_CAPTAINS: false,
  FF_PUBLIC_HOME_PLAYER_FOCUS: false,
  FF_PUBLIC_HOME_PHOTOS: true,
  FF_PUBLIC_HOME_COVERS: true,
  FF_PUBLIC_HOME_COMMENTS: false,
  FF_PUBLIC_HOME_LATEST_GAMES: false,
  FF_PUBLIC_HOME_EXPLORE: false,
  FF_PUBLIC_HOME_JOIN: false,
  FF_PUBLIC_GAMES_LIST: true,
  FF_PUBLIC_GAMES_VIEWS: true,
  FF_PUBLIC_GAMES_LADDER: true,
  FF_PUBLIC_GAMES_COVERS: true,
  FF_PUBLIC_GAMES_FRIENDLY: true,
  FF_PUBLIC_GAMES_LOOK: true,
  FF_PUBLIC_GAMES_UPSETS: true,
  FF_PUBLIC_GAME_SCOREBOARD: true,
  FF_PUBLIC_GAME_MVP: true,
  FF_PUBLIC_GAME_EVENTS: true,
  FF_PUBLIC_GAME_GOAL_CHART: true,
  FF_PUBLIC_GAME_GOAL_KINDS: true,
  FF_PUBLIC_GAME_FORECAST: true,
  FF_PUBLIC_GAME_DUEL: true,
  FF_PUBLIC_GAME_MAP: false,
  FF_PUBLIC_GAME_SQUADS: true,
  FF_PUBLIC_GAME_PICK_ORDER: true,
  FF_PUBLIC_GAME_FANS: true,
  FF_PUBLIC_MEMORIAL_RIBBON: true,
  FF_PUBLIC_GAME_STORY: true,
  FF_PUBLIC_GAME_MEDIA: true,
  FF_PUBLIC_GAME_COMMENTS: true,
  FF_PUBLIC_PLAYERS_PEOPLE: true,
  FF_PUBLIC_PLAYERS_RANKING: true,
  FF_PUBLIC_PLAYER_SUMMARY: true,
  FF_PUBLIC_PLAYER_HEADER: true,
  FF_PUBLIC_PLAYER_NUMBERS: true,
  FF_PUBLIC_PLAYER_MEDIA: true,
  FF_PUBLIC_PLAYER_CHARTS: true,
  FF_PUBLIC_PLAYER_RADAR: true,
  FF_PUBLIC_PLAYER_TEAMS: true,
  FF_PUBLIC_PLAYER_RIVALS: true,
  FF_PUBLIC_PLAYER_CAPTAIN_TAB: true,
  FF_PUBLIC_PLAYER_CAPTAIN_H2_H: false,
  FF_PUBLIC_PLAYER_SEASONS: true,
  FF_PUBLIC_CAPTAINS_DUEL: true,
  FF_PUBLIC_CAPTAINS_RANKING: false,
  FF_PUBLIC_CAPTAINS_NEXT_DAY: true,
  FF_PUBLIC_CAPTAINS_MATRIX: true,
  FF_PUBLIC_CAPTAINS_TOURNAMENT: true,
  FF_PUBLIC_SEASONS_PAGE: false,
  FF_PUBLIC_SEASONS_CARDS: true,
  FF_PUBLIC_SEASONS_FAME: false,
  FF_PUBLIC_CALENDAR_PAGE: false,
  FF_PUBLIC_CALENDAR_EVENTS: false,
  FF_PUBLIC_RULES_PAGE: true,
  FF_PUBLIC_VOTE_PAGE: false,
  FF_PUBLIC_SUGGEST_PAGE: false,
  FF_PUBLIC_SCORING_PAGE: true,
  FF_PUBLIC_SCORING_SHORT: true,
  FF_PUBLIC_COMPARE_SYSTEMS: true,
  FF_PUBLIC_COMPARE_PEOPLE: true,
  FF_PUBLIC_COMPARE_TOGETHER: true,
  FF_PUBLIC_COMPARE_BARS: true,
  FF_PUBLIC_COMPARE_RADAR: true,
  FF_PUBLIC_MEDIA_MOTION: true,
  FF_PUBLIC_MEDIA_PAGE: true,
  FF_PUBLIC_HISTORY_PAGE: false,
  FF_PUBLIC_PROFILE_ACCOUNT: true,
  FF_PUBLIC_PROFILE_PLAYER: true,
  FF_PUBLIC_PROFILE_SIGN_IN: true,
  FF_PUBLIC_PROFILE_BIRTHDAY: true,
  FF_PUBLIC_PROFILE_BIRTHDAY_CHOICE: false,
  FF_PUBLIC_PROFILE_PREFERENCES: true,
  FF_PUBLIC_PROFILE_PAGE: false,
  FF_PUBLIC_RELEASES_PAGE: true,
  FF_PUBLIC_RELEASES_FOR_PEOPLE: true,
  FF_PUBLIC_RELEASES_NEXT: true,
  FF_PUBLIC_STATES_PAGE: false,
  FF_PUBLIC_CONNECT_PAGES: false,
  FF_ADMIN_PAGE_DASHBOARD: false,
  FF_ADMIN_SIDEBAR_COUNTS: false,
  FF_ADMIN_SIDEBAR_COLLAPSE: true,
  FF_ADMIN_DASHBOARD_FEED: false,
  FF_ADMIN_PAGE_GAMES: true,
  FF_ADMIN_GAMES_QUEUE: true,
  FF_ADMIN_MISSING: true,
  FF_ADMIN_PAGE_PROCESS: true,
  FF_ADMIN_PAGE_PLAYERS: true,
  FF_ADMIN_TODO: true,
  FF_ADMIN_HISTORY: true,
  FF_ADMIN_PAGE_SEASON_CLOSE: true,
  FF_ADMIN_PAGE_NEW_PLAYER: true,
  FF_ADMIN_PAGE_CONNECT: false,
  FF_ADMIN_PAGE_USERS: true,
  FF_ADMIN_PAGE_PERMISSIONS: true,
  FF_ADMIN_PAGE_FEATURES: true,
  FF_ADMIN_PAGE_WIZARD: true,
  FF_ADMIN_PAGE_RELEASES: false,
  FF_ADMIN_PAGE_COMMENTS: true,
  FF_ADMIN_PAGE_SCHEDULE: true,
  FF_ADMIN_PAGE_TAGS: true,
  FF_ADMIN_MEDIA_VIDEO: true,
  FF_ADMIN_MEDIA_COMPRESS: true,
  FF_ADMIN_WIZARD_MEDIA: true,
  FF_PUBLIC_AVATAR_EDIT: true,
  FF_ADMIN_WIZARD_TAGS: true,
  FF_ADMIN_WIZARD_LIVE_SCORER: false,
  FF_ADMIN_WIZARD_FRIENDLY: true,
  FF_ADMIN_WIZARD_LOOK: true,
  FF_ADMIN_WIZARD_SCORE_CHECK: true,
  FF_ADMIN_PAGE_SERVER: true,
  FF_ADMIN_PAGE_VISITS: true,
  FF_ADMIN_PAGE_BACKUPS: true,
  FF_ADMIN_PAGE_MEDIA: true,
  FF_PUBLIC_PAGE_GAMES: true,
  FF_PUBLIC_PAGE_GAME: true,
  FF_PUBLIC_PAGE_PLAYERS: true,
  FF_PUBLIC_PAGE_PLAYER: true,
  FF_PUBLIC_PAGE_CAPTAINS: true,
  FF_PUBLIC_PAGE_COMPARE: true,
  FF_PUBLIC_PAGE_COMPARE_SYSTEMS: true,
  FF_PUBLIC_PAGE_SEASONS: false,
  FF_PUBLIC_PAGE_CALENDAR: false,
  FF_PUBLIC_PAGE_HISTORY: false,
  FF_PUBLIC_PAGE_PRIVACY: false,
  FF_PUBLIC_PAGE_RELEASES: true,
  FF_PUBLIC_PAGE_STATES: false,
  FF_PUBLIC_PAGE_TAGS: true,
  FF_PUBLIC_PAGE_MEDIA: true,
  FF_PUBLIC_PAGE_STATS: true,
  FF_PUBLIC_STATS_LEADERS: true,
  FF_PUBLIC_STATS_STRENGTH: true,
  FF_PUBLIC_PAGE_RULES: true,
  FF_PUBLIC_PAGE_VOTE: false,
  FF_PUBLIC_PAGE_SUGGEST: false,
  FF_PUBLIC_PAGE_SCORING: true,
  FF_PUBLIC_PAGE_SYMBOLS: true,
  FF_PUBLIC_PAGE_PROFILE: true,
  FF_PUBLIC_NOTIFICATIONS: true,
  FF_ADMIN_PAGE_CLAIMS: true,
  FF_PUBLIC_PROFILE_CLAIM: true,
  FF_PUBLIC_PAGE_REGISTER: true,
  FF_PUBLIC_SIGN_IN_REQUEST: true,
  FF_PUBLIC_PAGE_CONNECT: false,
};
