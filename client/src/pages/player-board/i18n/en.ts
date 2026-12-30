/** 1st, 2nd, 3rd, 4th, 11th. */
function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const end = teen ? undefined : ['st', 'nd', 'rd'][(n % 10) - 1];
  return `${n}${end ?? 'th'}`;
}

export const EN = {
  path: 'Breadcrumb',
  players: 'Players',
  failed: 'The player did not load',
  later: 'The server did not answer. Try again in a minute.',
  again: 'Try again',
  notFound: 'Player not found',
  notFoundText: 'The link is old or the player was removed.',
  allPlayers: 'All players',
  newcomer: 'New',
  newcomerHint: 'The first five games in the league',
  captain: 'Captain',
  inLeague: (games: string) => `${games} in the league`,
  pointsOf: (season: string) => `Points · ${season}`,
  rank: 'Rank',
  compareWith: 'Compare with another player',
  compare: 'Compare',
  tab: 'Tab',
  tabs: { player: 'Player', captain: 'As captain' },
  season: 'Season',
  none: 'No games yet',
  noneText: (next: string) =>
    `Numbers and charts appear here after the first published game. ${next}`,
  leagueGames: 'Games of the league',
  nonePublished: 'No published games yet.',
  gamesFailed: 'The games did not load',
  saturdayBySaturday: 'Saturday by Saturday',
  seasonBySeason: 'Season by season',
  goalsAndAssists: 'Goals and assists',
  teamWith: (name: string) => `The team with ${name}`,
  numbers: 'Numbers',
  medals: 'MVP medals',
  numbersHint:
    '+/− is team goals minus rival goals per game, summed. Balance is the outcome as a number: +1 a win, 0 a draw, −1 a loss. A header goal counts double. Every number follows the rating system chosen above; a season before S26/27 has the ancient one only.',
  charts: 'Form and trend',
  perGame: 'Points per game',
  perGameLabel: 'Points per game of the season',
  perGameHint: 'Accent bars are wins; the label is the game number.',
  oneSeason: 'One season at a time',
  oneSeasonPoints: 'Pick a season to see the points of every game.',
  oneSeasonSaturdays:
    'Pick a season to see every Saturday: played, won or missed.',
  show: (season: string) => `Show ${season}`,
  saturdays: 'Saturdays of the season',
  saturdaysLabel: (n: number) =>
    `${n} Saturdays; the number is points in the game`,
  /** What a cell of the season says after the game */
  cell: {
    win: (points: string) => `${points}, win`,
    missed: 'did not play',
    future: 'not played yet',
  },
  legend: {
    number: 'Number: points',
    accent: 'Accent: win',
    missed: '–: did not play',
    empty: 'Empty: not played yet',
  },
  lastFive: 'Last five',
  streak: (n: number) => `Best win streak: ${n}`,
  sources: 'Where the points come from',
  bySource: 'Points by source, season',
  source: {
    foot: 'Goals by foot',
    head: 'Goals by head (×2 points)',
    penalties: 'Penalties',
    assists: 'Assists',
    own: 'Own goals (−1 each, −2 after a header)',
  },
  draft: {
    title: 'First and second draft',
    first: '1st draft',
    second: '2nd draft',
    hint: 'Games played in the team that picked first or second.',
  },
  rivals: {
    title: 'Opponents and allies',
    opponents: 'Toughest opponents',
    allies: 'Best allies',
    nobody: 'Nobody yet.',
    opponentsHint:
      'Win rate of the player of this page when the other one was in the other team. At least 5 games.',
    alliesHint:
      'Win rate of the player of this page when the other one was in the same team. At least 5 games.',
    few: 'Not enough games yet',
    fewText: 'Opponents and allies need at least 5 games with the same player.',
    allTime: 'Show all time',
  },
  seasons: 'Seasons',
  seasonsCaption: 'Statistics by season',
  seasonsHint:
    'Days are the Saturdays the player took part in. Only published games count.',
  asCaptain: {
    title: 'Results',
    bySeason: 'Results as captain, by season',
    none: 'No games as captain yet.',
    hint: 'W win, D draw, L loss. Only published games count.',
    rivals: 'Rival captains and picks',
    rivalsCaption: 'Record against other captains',
    games: 'Games',
  },
  media: 'Photo and video',
  allMedia: 'All with this player',
  style: 'Style of play',
  styleHint:
    'The edge is the best of the league, the dashed line is the league average. Per game; presence is the share of the league games.',
  teams: 'Positions and teams',
  positionHint: 'Position: share of the games started in it, from S26/27.',
  colorHint: 'Team colour: wins–draws–losses and the win rate.',
  blockFailed: 'This block did not load',
  /** Before the marks of the last games */
  last: 'Last games',
  inSeasons: (games: string, seasons: number) =>
    `${games} in ${seasons} seasons`,
  figures: {
    /** The place of a player: "3rd" */
    place: (n: number) => ordinal(n),
    placeName: 'Place',
    shared: (points: string, more: number) =>
      `${points}, shared with ${more} more`,
    points: 'Points',
    unranked: 'not in the ranking',
    scored: 'Goals and assists',
    perGame: (n: string) => `${n} a game`,
    byHead: (n: number) => `${n} by head`,
    won: 'Games won',
    of: (won: number, games: number) => `${won} of ${games}`,
    inRow: (n: number) => `${n} in a row`,
  },
  facts: {
    foot: 'Goals by foot',
    head: 'Goals by head',
    double: 'count double',
    penalties: 'Penalties',
    assists: 'Assists',
    own: 'Own goals',
    difference: 'Goal difference',
    balance: 'Balance',
    record: (won: number, draws: number, lost: number) =>
      `${won} won, ${draws} drawn, ${lost} lost`,
    streak: 'Best win streak',
    drafts: '1st and 2nd draft',
    inCareer: 'In the whole career',
    inSeason: 'In this season',
  },
  /** The outcome of a game after its points */
  outcomes: { W: 'won', D: 'draw', L: 'lost', I: 'injured' },
  showAllGames: (n: number) => `Show all ${n} games`,
  saturdaysHint:
    'The number is points. Yellow: a win, red: a loss, grey: the rest.',
  friendly: {
    title: 'Friendly games',
    record: (goals: number, assists: number) =>
      `goals: ${goals} · assists: ${assists}`,
    hint: 'They count for nothing in the league and are not in the numbers of this page.',
  },
  openGame: 'Press a game to open it.',
  yearsHint:
    'Points; under the season: games, goals + assists. Press a season to see its games.',
};

export type PlayerPageTexts = typeof EN;
