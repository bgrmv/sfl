import { plural } from '@shared/i18n';

export const EN = {
  players: 'Players',
  statistics: 'Statistics',
  /** The first line under the title */
  lead: (players: string, games: string, period: string) =>
    `${players} · ${games} · ${period}`,
  publishedOnly: 'only published games count',
  allNumbers: 'All numbers in Statistics',
  compare: 'Compare',
  season: 'Season',
  scopes: { season: 'Season', career: 'Career' },
  games: 'Games',
  position: 'Position',
  anyPosition: 'Any position',
  captains: 'Captains',
  captain: 'Captain',
  activeOnly: 'Active only',
  search: 'Search',
  searchHint: 'Search by name or number',
  view: 'View',
  views: { table: 'Table', cards: 'Cards' },
  peopleHint:
    'Who played more goes first. Form: the last five games by the score, the newest on the right. The position is the usual one, without it the one played most.',
  scoring: 'Scoring:',
  onlySystem: 'the only system before S26/27',
  compareSystems: 'compare the systems',
  rankingHint:
    'The mark next to the place is its change since the previous game: ▲ up, ▼ down, – the same, NEW without a place before it. OG is own goals. Balance is the outcome as a number: +1 a win, 0 a draw, −1 a loss. Form: the last five outcomes, W win, D draw, L loss, ✚ injured. The place is counted among the players shown: with Active only, among those who played in the last six months. Every number follows the rating system chosen above the table; a season before S26/27 has the ancient system only.',
  showing: (shown: number, all: number) => `Showing ${shown} of ${all}`,
  showMore: 'Show more',
  loadingPlayers: 'Loading players…',
  playersFailed: 'Players are not available',
  noAnswer: 'The server did not answer.',
  again: 'Try again',
  noMatch: 'No players match',
  noMatchText: 'Nobody fits the search and the filters.',
  showEveryone: 'Show everyone',
  none: 'No players yet',
  noneText: (next: string) =>
    `The table appears here after the first published game. ${next}`,
  showAllTime: 'Show all time',
  /** The players of a position: the title and the button that opens all of them */
  sections: {
    FWD: { name: 'Forwards', all: (n: number) => `All ${n} forwards` },
    MID: { name: 'Midfielders', all: (n: number) => `All ${n} midfielders` },
    DEF: { name: 'Defenders', all: (n: number) => `All ${n} defenders` },
    GK: { name: 'Goalkeepers', all: (n: number) => `All ${n} goalkeepers` },
    None: {
      name: 'Position not set',
      all: (n: number) => `All ${n} players without a position`,
    },
  },
  /** A word under or beside its number, which has its own look */
  words: {
    games: (n: number) => plural('en', n, { one: 'game', other: 'games' }),
    goals: (n: number) => plural('en', n, { one: 'goal', other: 'goals' }),
    assists: (n: number) =>
      plural('en', n, { one: 'assist', other: 'assists' }),
    points: (n: number) => plural('en', n, { one: 'point', other: 'points' }),
  },
  leaders: {
    byPoints: 'Leaders by points',
    place: 'Place',
    sharing: (names: string) => `The same place and points: ${names}`,
    byNumber: 'Best by one number',
    plusMinus: 'Best +/−',
    more: (n: number) => `and ${n} more`,
  },
  ranking: 'Player ranking',
  linesHint:
    'Under a name: games, goals + assists, then +/−. All the numbers are in the table.',
  /** A game inside a sentence; `season` is empty when the season is known */
  gameOf: (game: number, season: string) =>
    `${season ? `${season} ` : ''}game ${game}`,
  draft: 'draft',
  /** The buttons with a cross that take a filter off */
  off: {
    from: (game: number, season: string) =>
      `From ${season ? `${season} ` : ''}game ${game}`,
    to: (game: number, season: string) =>
      `To ${season ? `${season} ` : ''}game ${game}`,
    min: (n: number) => `${n}+ games`,
    inactive: 'With inactive',
    position: (code: string) => `Position ${code}`,
    remove: (filter: string) => `Remove filter: ${filter}`,
  },
  settings: 'Settings',
  filters: 'Filters',
  activeFilters: 'Active filters',
  points: 'Points',
  system: 'System',
  aboutSystem: {
    Ancient: 'About the Ancient system',
    Positional: 'About the Positional system',
  },
  rule: {
    Ancient: 'Ancient: goals and assists; +/− and balance stand apart.',
    Positional:
      'Positional: goals and assists plus a bonus or a fine for the result, by the role.',
  },
  fromSeason: 'The positional system exists from S26/27.',
  mixed: (counted: number, games: number) =>
    `Here it counts ${counted} of ${games} games, those from S26/27.`,
  mode: 'Mode',
  numbers: 'Numbers',
  values: { total: 'Total', game: 'Per game' },
  aboutValues: 'About total and per game',
  valuesHint:
    'Total: the sums of the chosen games. Per game: every number divided by the games played, the place by points per game.',
  drafts: 'Drafts',
  aboutDrafts: 'About drafts',
  draftsHint:
    'Count the unpublished games too: a preview for the staff. The ranking of the league stays the published games.',
  preview: 'Preview.',
  previewText: (games: number) =>
    `Includes ${games} unpublished ${plural('en', games, { one: 'game', other: 'games' })}: not the official ranking.`,
  minGames: 'Min. games',
  aboutMin: 'About min. games',
  minHint: (n: number) =>
    `Players with fewer than ${n} games are left out of the table.`,
  minHintZero:
    'Players with fewer games are left out of the table; 0 counts everyone.',
  from: 'From',
  to: 'to',
  firstGame: 'First game',
  lastGame: 'Last game',
  allGames: 'All games',
  mainPosition: 'Main position',
  all: 'All',
  aboutCaptains: 'About captains',
  captainsHint:
    'Who captained at least one game of the period; with Drafts on, the drafts count too.',
  rules: 'Rules',
  howPoints: 'How points work',
  codex: 'Codex',
  statsFailed: 'Statistics are not available',
  statsFailedText: 'The server did not answer. Try again in a minute.',
  loadingStats: 'Loading statistics…',
  noFit: 'Nobody fits these games and filters.',
  caption: (system: string, period: string) =>
    `Player ranking, ${system} system, ${period}`,
  columns: {
    place: 'Place',
    placeHint:
      'Place: by the points of the chosen system, equal points share it',
    picture: 'Picture',
    player: 'Player',
    number: 'Number',
    games: 'Games',
    total: 'Total',
    head: 'Head',
    strength: 'Strength',
    strengthHint:
      'Expected points per game: the forecast of a game stands on it',
  },
  tableHint:
    'Only published games count. The small mark at the points is the move of the place since the previous game: ▲ up, ▼ down, NEW without a place before it. Form: the last five outcomes, W win, D draw, L loss, ✚ injured. The place follows the points: equal points share a place, and the next one counts everybody above (1, 2, 2, 4). The search keeps it.',
};

export type StatsTexts = typeof EN;
