import { plural } from '@shared/i18n';

export const EN = {
  pair: {
    playoff: 'Play-off match',
    calendar: (game: number) => `Calendar game ${game}`,
    notMet: 'Not met yet',
    met: (times: number) =>
      times === 1 ? 'Met once' : `Met ${String(times)} times`,
    /** The games as captain of the two, summed */
    games: (n: number) =>
      `${n} ${plural('en', n, { one: 'game', other: 'games' })} of the two`,
    firstGame: 'a first game as captain',
    waiting: (game: number) => `waiting since game ${game}`,
    planned: 'drafts keep alternating to the end of the regular stage',
    repeats: 'one of them repeats the last draft',
  },
  shift: {
    /** The mark in the table: short, there is room for four letters */
    fresh: 'NEW',
    freshName: 'New in the table',
    same: 'Same place',
    up: (places: number) => `Up ${places}`,
    down: (places: number) => `Down ${places}`,
  },
  traits: { active: 'Active', recentCaptain: 'Recent captain' },
  groups: { recent: 'Recent', others: 'Others' },
  /** The tiles of the numbers; the name of a tile comes from the metrics */
  cards: {
    perDay: (n: string) => `${n} per day`,
    injured: (n: number) => `${n} injured`,
    first: (n: number) => `first ${n}`,
    winning: (n: number) => `winning ${n}`,
    ofGoals: (share: string) => `${share} of goals`,
    ranking: 'in the ranking',
    streak: (n: number) => `best streak ${n}`,
  },
};

export type PlayerTexts = typeof EN;
