import { plural } from '../words';

const count = (n: number, one: string, other: string) =>
  `${n} ${plural('en', n, { one, other })}`;

export const EN = {
  game: (number: number) => `Game ${number}`,
  /** Before the name of the captain; `sfl-team-name` makes this part quiet. */
  teamPrefix: 'Team ',
  colors: { yellow: 'Yellow', red: 'Red' },
  outcomes: {
    W: { letter: 'W', name: 'Won' },
    D: { letter: 'D', name: 'Draw' },
    L: { letter: 'L', name: 'Lost' },
  },
  systems: { Ancient: 'Ancient', Positional: 'Positional' },
  unknown: 'Unknown',
  goals: (n: number) => count(n, 'goal', 'goals'),
  assists: (n: number) => count(n, 'assist', 'assists'),
  games: (n: number) => count(n, 'game', 'games'),
};

export type LeagueTexts = typeof EN;
