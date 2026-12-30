import { friendlyDay } from '@sfl/domain';
import { numberText, plural } from '../words';

const count = (n: number, one: string, other: string) =>
  `${numberText(n)} ${plural('en', n, { one, other })}`;

export const EN = {
  /** The number as it is, also from the address of the page; a friendly game has none (S10.228). */
  game: (number: number | string) =>
    friendlyDay(Number(number)) ? 'Friendly game' : `Game ${number}`,
  /** Before the name of the captain; `sfl-team-name` makes this part quiet. */
  teamPrefix: 'Team ',
  colors: { yellow: 'Yellow', red: 'Red' },
  outcomes: {
    W: { letter: 'W', name: 'Won' },
    D: { letter: 'D', name: 'Draw' },
    L: { letter: 'L', name: 'Lost' },
  },
  /** The outcomes of some games: "7 W · 2 D · 1 L" */
  record: (won: number, draws: number, lost: number) =>
    `${won} W · ${draws} D · ${lost} L`,
  systems: { Ancient: 'Ancient', Positional: 'Positional' },
  unknown: 'Unknown',
  goals: (n: number) => count(n, 'goal', 'goals'),
  assists: (n: number) => count(n, 'assist', 'assists'),
  games: (n: number) => count(n, 'game', 'games'),
  /** The codes of the board stay (`GK`, `DS`); these are the names in the hints. */
  positions: {
    none: 'No position',
    GK: 'Goalkeeper',
    DEF: 'Defender',
    DS: 'Sea defender',
    DC: 'Centre-back',
    DD: 'Dune defender',
    MID: 'Midfielder',
    MS: 'Sea midfielder',
    MH: 'Holding midfielder',
    MC: 'Central midfielder',
    MA: 'Attacking midfielder',
    MD: 'Dune midfielder',
    FWD: 'Forward',
    FS: 'Sea forward',
    FC: 'Centre-forward',
    FD: 'Dune forward',
  },
  /** The axes of the radar (GLOSSARY «Стиль игры») */
  styleAxes: {
    goals: 'Goals',
    assists: 'Assists',
    headers: 'Headers',
    wins: 'Wins',
    mvp: 'MVP',
    presence: 'Presence',
  },
  medals: { 1: 'Gold', 2: 'Silver', 3: 'Bronze' },
  /** The name of the medal picture: the place and what it is for */
  mvpMedals: { 1: 'Gold MVP', 2: 'Silver MVP', 3: 'Bronze MVP' },
  nextSaturday: (day: string) => `The next Saturday is ${day}.`,
  players: (n: number) => count(n, 'player', 'players'),
  points: (n: number) => count(n, 'point', 'points'),
  /** The author whose account is deleted: the server sends the English words */
  formerUser: 'Former user',
  /** The whole career in a list of seasons; `inline` stands inside a sentence. */
  allTime: { name: 'All time', inline: 'all time' },
};

export type LeagueTexts = typeof EN;
