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
};

export type PlayerTexts = typeof EN;
