import { plural } from '@shared/i18n';

export const EN = {
  title: 'SFL, amateur football league',
  last: {
    title: 'Last game',
    /** The score for a screen reader: "Team Andy 4 to 1 Team Boris" */
    score: (a: string, scoreA: number, scoreB: number, b: string) =>
      `${a} ${scoreA} to ${scoreB} ${b}`,
    noGoals: 'No goals',
    open: 'Open the game',
    failed: 'The games did not load',
    later: 'Open the page again a little later.',
    loading: 'Loading the last game…',
    empty: 'No published games yet',
    emptyText:
      'The score, the goals and the MVPs of the last game will be here.',
  },
  next: {
    title: (day: string) => `Next Saturday · ${day}`,
    link: 'Captains',
    skipped: 'No game this Saturday',
    empty:
      'The two captains of the Saturday will be here when the captains tournament has a pair to suggest.',
    regular: (game: number, games: number) =>
      `Game ${game} of ${games} of the regular stage`,
    playoff: 'Play-off',
  },
  season: {
    title: (season: string, played: number, total: number) =>
      `${season}: ${played} of ${total} Saturdays`,
    label: 'The Saturdays of the season',
    link: 'All games',
    wins: (n: number) =>
      `${n} ${plural('en', n, { one: 'win', other: 'wins' })}`,
    marks: {
      yellow: 'Yellow won',
      red: 'Red won',
      draw: 'Draws',
      waiting: 'Not published',
      skipped: 'No game',
      next: 'Next Saturday',
    },
  },
  loading: 'Loading…',
  top: {
    title: 'Top of the season',
    link: 'Statistics',
    empty:
      'The five with most points will be here after the first published games.',
  },
  runs: {
    title: 'On a run',
    link: 'Players',
    wins: (n: number) =>
      `${n} ${plural('en', n, { one: 'win', other: 'wins' })} in a row`,
    empty:
      'Who won two games in a row or more will be here after the first published games.',
  },
  captains: {
    title: 'Captains',
    link: 'Captains',
    record: (won: number, drawn: number, lost: number) =>
      `${won} won, ${drawn} drawn, ${lost} lost`,
    empty:
      'Who wins more as captain will be here after the first published games.',
    few: '– led fewer than 5 games, no place yet',
  },
  before: { title: 'Games before it', link: 'All games' },
  photos: { title: 'Fresh photos', link: 'Album' },
  explore: {
    title: 'Explore',
    /** The name of the page and what is there */
    pages: {
      '/rules': ['Rules', 'The codex of the league'],
      '/scoring': ['How points work', 'Two rating systems'],
      '/seasons': ['Seasons', 'Awards and hall of fame'],
      '/captains': ['Captains', 'Who picks first'],
      '/media': ['Photo and video', 'The album'],
      '/history': ['History', 'Since 1980'],
    },
  },
  join: {
    label: 'Join',
    title: 'Sign in to make it yours',
    text: 'Link your player, vote on the rules, add your birthday and get a reminder before the draft.',
    signIn: 'Sign in',
  },
  birthdays: {
    title: 'Birthdays',
    failed: 'Birthdays did not load',
    later: 'Open the page again a little later.',
    happy: (name: string) => `Happy birthday, ${name}!`,
    turnsToday: (age: number) => `Turns ${age} today.`,
    turns: (age: number) => `turns ${age}`,
    tomorrow: 'Tomorrow',
    inDays: (n: number) =>
      `In ${n} ${plural('en', n, { one: 'day', other: 'days' })}`,
    empty: 'No birthdays in the coming months',
    emptyText: 'The birthdays of this month and the next three appear here.',
    all: (n: number) => `Show all, ${n}`,
    less: 'Show fewer',
    own: 'My birthday',
  },
};

export type HomeTexts = typeof EN;
