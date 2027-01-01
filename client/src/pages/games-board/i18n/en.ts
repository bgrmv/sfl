import { plural } from '@shared/i18n';

export const EN = {
  title: 'Games',
  lead: 'Published games of the season.',
  list: 'Games of the season',
  season: 'Season',
  how: 'How to show the games',
  views: {
    posters: 'Posters',
    season: 'Season',
    goals: 'Goals',
    table: 'Table',
  },
  drafts: 'Drafts',
  upsets: 'Only unexpected wins',
  upset: (percent: string) => `Unexpected win, forecast ${percent}`,
  noUpsets: (season: string) => `No unexpected wins in ${season}`,
  noUpsetsText: (percent: string) =>
    `A win is unexpected when the forecast by Ancient gave the winner ${percent} or less.`,
  allGames: 'Show all games',
  saturdays: (season: string) => `Saturdays of ${season}`,
  weeksOff: 'Weeks without a game',
  noGameOn: (date: string) => `${date}: no game`,
  loading: 'Loading games…',
  none: 'No games yet',
  noneSoon: (season: string) =>
    `Games of ${season} appear here once they are published.`,
  noneInSeason: 'No games in this season',
  nonePublished: (season: string) => `No game of ${season} was published.`,
  show: (season: string) => `Show ${season}`,
  noMatch: 'No games match',
  noMatchText: 'No published game of the season fits these filters.',
  clear: 'Clear filters',
  game: 'Game',
  date: 'Date',
  score: 'Score',
  draft: 'Draft',
  failed: 'The games did not load.',
  wait: 'Loading…',
  again: 'Try again',
  more: 'Show more games',
  all: 'All games of the season are here.',
  filters: {
    goals: 'Total goals',
    captain: 'Captain',
    result: 'Result',
    medal: 'Medal',
  },
  /** How close the game was */
  results: { draw: 'draw', one: 'by one goal', more: 'by two or more' },
  course: {
    unknown: 'The order of the goals of this game is not known.',
    none: 'No goals in this game.',
    summary: (goals: string) => `The course of the score: ${goals}`,
    how: 'The colour shows who was ahead after each goal, the height shows by how much. A scorer has the colour of the own team. The dotted line is half-time.',
    ladder:
      'Each team has its own line: a goal takes it up, a header by two. The higher line is ahead. The vertical line is half-time.',
  },
  goals: 'The goals of the season',
  legend:
    'Up: the 1st draft, down: the 2nd. A block is a goal, a header is two. Under a column is the number of the game, press it to see the date and the scorers.',
  noGoals: 'no goals',
  open: 'Open the game',
  records: 'Season records',
  biggestWin: 'Biggest win',
  comeback: 'Best comeback',
  highest: 'Highest score',
  between: (a: string, b: string, game: number) =>
    `${a} against ${b}, game ${game}`,
  mvpMedals: 'MVP medals',
  mvpOfSeason: 'MVP of the season',
  times: (n: number) =>
    `${n} ${plural('en', n, { one: 'time', other: 'times' })}`,
};

export type GamesTexts = typeof EN;
