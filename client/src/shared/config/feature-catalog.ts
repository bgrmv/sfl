/**
 * Catalog of the feature flags. The VALUE of a flag (on/off) lives in the environment files
 * (`features.dev.ts` for `environment.ts`, `environment.prod.ts`) under the same name;
 * it is what the release starts with, the admin moves the audience of a flag on the page
 * Roles and permissions without a release (S8.29, ADR 0037);
 * this file keeps only what is known about a block: does it show made up data, what is
 * still missing. Name mask: `FF_<NAME_OF_FEATURE_OR_CONTENT_BLOCK>`.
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
  FF_SHELL_SEARCH: dummy(
    'Search of players and games: PlayersStore + GamesStore',
  ),
  FF_SHELL_THEME_SWITCH: dummy(
    'Light theme is S10.50; the switch is only a stub',
  ),
  FF_SHELL_FOOTER: dummy('Owner texts: address, time, e-mail, socials'),
  FF_SHELL_RELEASE_LINK: live('Link to the release notes (S10.51)'),

  // ---- design features (docs/design/flip-board-and-ribbon.md)
  FF_DESIGN_FLIP_BOARD: live(
    'Split-flap digits of the score and the countdown',
  ),
  FF_DESIGN_SEASON_RIBBON: live('GamesStore: every Saturday of the season'),
  FF_DESIGN_PERSON_NAME_TIP: live(
    'The tooltip Name «Nickname» Surname over a shown name (S10.154)',
  ),

  // ---- home
  FF_HOME_NEXT_GAME: dummy(
    'Date and countdown are real; captains of the day, head to head, RSVP are not',
  ),
  FF_HOME_LAST_GAME: live('GamesStore: last published game'),
  FF_HOME_KPIS: live('Games and players of the season'),
  FF_HOME_TOP_SEASON: live('PlayersStatsStore ranking'),
  FF_HOME_HOT: dummy('Records and streaks feed (domain)'),
  FF_HOME_FORM: live('Goals per game and wins by team from the games'),
  FF_HOME_ON_THIS_DAY: dummy('Games and photos of past years on this date'),
  FF_HOME_BIRTHDAYS: dummy('Birthdays with the consent of the player (S10.44)'),
  FF_HOME_MINI_CALENDAR: live(
    'Saturdays from the games; skipped weeks need S10.18',
  ),
  FF_HOME_VOTE: dummy('Votes (S10.35)'),
  FF_HOME_CAPTAINS: live('Record as captain from the metadata'),
  FF_HOME_PLAYER_FOCUS: dummy('Player of the week: biggest rise in the table'),
  FF_HOME_PHOTOS: live('The newest photos of the album (S15.11)'),
  FF_HOME_COMMENTS: dummy('Comments (S10.22)'),
  FF_HOME_LATEST_GAMES: live('GamesStore'),
  FF_HOME_EXPLORE: live(),
  FF_HOME_JOIN: live(),

  // ---- games
  FF_GAMES_LIST: live(
    'GameService.findPublished: portions of 10 newest first, MVP and medal filters (S10.102)',
  ),
  FF_GAMES_VIEWS: live(
    'Games as posters, the season in goals and the course of every game next to the table (S10.181)',
  ),
  FF_GAME_SCOREBOARD: live(
    'GamesStore: score, captains and the score of each half (S10.104)',
  ),
  FF_GAME_MVP: live('GamesStore: metadata.mvpListIds'),
  FF_GAME_EVENTS: live(
    'The goals in order, by halves when the half-time is known (S10.27, S10.104)',
  ),
  FF_GAME_GOAL_CHART: live(
    'The course of the score from the order of the goals (S10.150)',
  ),
  FF_GAME_GOAL_KINDS: live(
    'The goals by kind of each team from the statistics (S10.150)',
  ),
  FF_GAME_FORECAST: live(
    'The expected and the real percent of the teams from metadata.forecast (S10.149)',
  ),
  FF_GAME_DUEL: live(
    'The captains face to face, the announcement of a game ahead: GET /games/duel (S10.149)',
  ),
  FF_GAME_MAP: dummy('Positions on the pitch (S10.38)'),
  FF_GAME_SQUADS: live(
    'GamesStore + PlayersStore: team colours, G+A, medals, transfers, injuries',
  ),
  FF_GAME_PICK_ORDER: live(
    'The squads in the order of the draft with the number of the pick (S10.139)',
  ),
  FF_MEMORIAL_RIBBON: live(
    'The black ribbon next to the name of a person who died, everywhere (S8.32)',
  ),
  FF_GAME_FANS: live('GamesStore: fans, people with the FAN mark (S10.141)'),
  FF_GAME_STORY: live('GamesStore: description'),
  FF_GAME_MEDIA: live('MediaService: photos of the game (S10.19)'),
  FF_GAME_COMMENTS: live(
    'CommentsService: approved comments and the form (S10.22)',
  ),

  // ---- players, captains
  FF_PLAYERS_RANKING: dummy(
    'Ranking by season and system (PlayersStore + statistics)',
  ),
  FF_PLAYER_HEADER: live('PlayersStatsStore'),
  FF_PLAYER_NUMBERS: live('PlayersStatsStore'),
  FF_PLAYER_MEDIA: live('MediaService: photos of the player (S10.19)'),
  FF_PLAYER_CHARTS: live(
    'Points per game and Saturdays from GET /stats/players/:id/games (S10.163), form and sources of points from the metadata',
  ),
  FF_PLAYER_RADAR: dummy('Radar: league averages per axis (S10.58)'),
  FF_PLAYER_RIVALS: dummy(
    'Opponents and allies from the history of games with squads',
  ),
  FF_PLAYER_CAPTAIN_TAB: live('Results as captain by season'),
  FF_PLAYER_CAPTAIN_H2_H: dummy(
    'Head to head of captains and first picks (S10.5)',
  ),
  FF_PLAYER_SEASONS: live('Statistics by season'),
  FF_CAPTAINS_RANKING: live('Record as captain from the player metadata'),
  FF_CAPTAINS_NEXT_DAY: live(
    'Next pairs of the captains tournament and the final series (S10.136)',
  ),
  FF_CAPTAINS_MATRIX: live(
    'Everyone against everyone of the regular stage, from the games (S10.136)',
  ),
  FF_CAPTAINS_TOURNAMENT: live(
    'Captains tournament (S10.136): the page Captains and the suggestions of the match wizard',
  ),

  // ---- league pages
  FF_SEASONS_PAGE: live(
    'Top three, awards, seasons compared from the metadata',
  ),
  FF_SEASONS_FAME: dummy('Wins by colour and records since 1980 (S10.4)'),
  FF_CALENDAR_PAGE: live(
    'Saturdays are computed, played games from GamesStore; skipped weeks need S10.18',
  ),
  FF_CALENDAR_EVENTS: dummy(
    'Birthdays (S10.44), ends of votes (S10.35), iCal (S10.36)',
  ),
  FF_RULES_PAGE: live(
    'Codex: the owner text of the rules for S26/27; history of changes later (S10.35)',
  ),
  FF_VOTE_PAGE: dummy('Votes (S10.35)'),
  FF_SUGGEST_PAGE: dummy('Anonymous proposals (S10.37)'),
  FF_SCORING_PAGE: live('Texts from GLOSSARY.md, numbers from @sfl/domain'),
  FF_COMPARE_SYSTEMS: live('Scoring systems table from @sfl/domain'),
  FF_COMPARE_PEOPLE: live('Numbers and form from PlayersStatsStore'),
  FF_COMPARE_TOGETHER: dummy(
    'Games together and against each other: needs squads of every game',
  ),
  FF_MEDIA_PAGE: live('MediaService: photos of the league (S10.23)'),
  FF_HISTORY_PAGE: dummy('History written by the owner (S10.24)'),
  FF_PROFILE_ACCOUNT: live(
    'GET/PATCH /me: own fields, Google data read-only (S10.90)',
  ),
  FF_PROFILE_PLAYER: live('GET /me: the linked player (S10.90)'),
  FF_PROFILE_SIGN_IN: live('GET /me: accounts of services (S10.90)'),
  FF_PROFILE_PREFERENCES: live(
    'PATCH /me/preferences: how the pages open for me (S10.169)',
  ),
  FF_PROFILE_PAGE: dummy('My data: the export (S10.33)'),
  FF_RELEASES_PAGE: live('Release notes from docs/releases (S10.51)'),
  FF_RELEASES_NEXT: live(
    'Plan from docs/releases/ROADMAP.md and the backlog (S10.51)',
  ),
  FF_STATES_PAGE: live(),

  // ---- connect
  FF_CONNECT_PAGES: dummy('One-day connect links (S8.13)'),

  // ---- admin
  FF_ADMIN_DASHBOARD: live('Drafts and unlinked players are real'),
  FF_ADMIN_SIDEBAR_COUNTS: dummy(
    'Counters of the queue, links, comments, releases',
  ),
  FF_ADMIN_SIDEBAR_COLLAPSE: live(
    'The admin menu narrows to a rail of icons, kept in the browser (S10.134)',
  ),
  FF_ADMIN_DASHBOARD_FEED: live(
    'Comments, votes and the action log (S10.22, S10.35)',
  ),
  FF_ADMIN_CONFIRM: live(
    'GameService: confirm, take back, revoke (S10.35); Confirm in the wizard (S10.142)',
  ),
  FF_ADMIN_MISSING: live(
    'GET /games/missing: past Saturdays without a game, badge and list',
  ),
  FF_ADMIN_PROCESS: live(
    'GET /games/queue: the queue of old games, the step Note and the floating note (S10.40)',
  ),
  FF_ADMIN_PLAYERS: live(
    'PlayersStore with the edit and delete dialogs; left: archive (S10.32), account status',
  ),
  FF_ADMIN_TODO: live(
    'To-do list of a game in the wizard; open items stop the confirmation (S10.99)',
  ),
  FF_ADMIN_HISTORY: live(
    'GET /games/:id/history: Reviewer edits in "To check", the question before a change of a game on review (S10.158)',
  ),
  FF_SEASON_CLOSE: live(
    'Close season: the list of tasks when a season is over, the kept results (S10.140)',
  ),
  FF_ADMIN_NEW_PLAYER: live(
    'Add player: a page of its own, the player and the person (S10.106)',
  ),
  FF_ADMIN_CONNECT: live('Links by Google (S8.13); login, QR, bulk: S10.48'),
  FF_ADMIN_USERS: live('Roles of users (S8.9)'),
  FF_ADMIN_PERMISSIONS: live(
    'Roles and permissions: the threshold of each action (S8.28), who sees each feature (S8.29)',
  ),
  FF_ADMIN_RELEASES: dummy('Technical releases (S10.51)'),
  FF_ADMIN_COMMENTS: live('Moderation queue of comments (S10.22)'),
  FF_ADMIN_SCHEDULE: dummy('Schedule, skipped weeks, dual players (S10.18)'),
  FF_ADMIN_TAGS: live('Rename, merge and delete tags (S14.6)'),
  FF_WIZARD_MEDIA: live('The step Media of the wizard (S15.8)'),
  FF_AVATAR_EDIT: live('Photos of people: the admin and the profile (S15.4)'),
  FF_WIZARD_TAGS: live('Tags of the game on the step Story (S14.3)'),
  FF_WIZARD_SCORE_CHECK: live(
    'The final score against the statistics on the step Statistics (S10.85)',
  ),
  FF_ADMIN_SERVER: live(
    'Disk, memory and processor of the server, the space for the archive (S9.3)',
  ),
  FF_ADMIN_MEDIA: live(
    'Upload, caption, links to a game and a player (S10.19)',
  ),

  // ---- shell (added with the environments)

  // ---- pages: the route, the item of the menu and the link of the footer (one flag each)
  FF_PAGE_GAMES: live('Games list'),
  FF_PAGE_GAME: live('One game'),
  FF_PAGE_PLAYERS: live('Players ranking'),
  FF_PAGE_PLAYER: live('One player'),
  FF_PAGE_CAPTAINS: live('Captains'),
  FF_PAGE_COMPARE: live('Compare players'),
  FF_PAGE_COMPARE_SYSTEMS: live('Compare scoring systems'),
  FF_PAGE_SEASONS: live('Seasons'),
  FF_PAGE_CALENDAR: live('Calendar'),
  FF_PAGE_HISTORY: live('History'),
  FF_PAGE_PRIVACY: live('Privacy'),
  FF_PAGE_RELEASES: live('Release notes'),
  FF_PAGE_STATES: live('States of the interface'),
  FF_PAGE_TAGS: live('The map of the tags and the page of a tag (S14.5)'),
  FF_PAGE_MEDIA: live('Photo and video'),
  FF_PAGE_STATS: live(
    'Statistics: season, career and a period, both systems (S10.30)',
  ),
  FF_STATS_STRENGTH: live(
    'Strength of a player in STATS: the period and the career (S10.152)',
  ),
  FF_PAGE_RULES: live('Codex: the rules of the game'),
  FF_PAGE_VOTE: live('Votes'),
  FF_PAGE_SUGGEST: live('Proposal or complaint'),
  FF_PAGE_SCORING: live('How points work'),
  FF_PAGE_SYMBOLS: live('Symbols: every icon and mark of the site'),
  FF_PAGE_PROFILE: live('My profile'),
  FF_NOTIFICATIONS: live(
    'The bell with the unread and the page of the notifications (S10.159)',
  ),
  FF_PAGE_CONNECT: live('Connect an account'),
  FF_ADMIN_CLAIMS: live('"This is me" claims: the queue of the staff (S10.91)'),
  FF_PROFILE_CLAIM: live('"This is me" in the profile (S10.91)'),
  FF_PAGE_REGISTER: live(
    'Registration after Google (S8.20); the server switch REGISTRATION_OPEN decides',
  ),
  FF_SIGN_IN_REQUEST: live(
    'Request for access under Continue with Google, queue in Users (S8.26)',
  ),
  FF_PAGE_LEGACY: live('Old Material pages under /legacy'),
} as const satisfies Record<string, FeatureMeta>;

export type FeatureKey = keyof typeof FEATURE_CATALOG;
export const FEATURE_KEYS = Object.keys(FEATURE_CATALOG) as FeatureKey[];
