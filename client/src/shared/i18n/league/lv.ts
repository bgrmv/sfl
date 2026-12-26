import { plural } from '../words';
import type { LeagueTexts } from './en';

const count = (n: number, zero: string, one: string, other: string) =>
  `${n} ${plural('lv', n, { zero, one, other })}`;

export const LV: LeagueTexts = {
  game: number => `${number}. spēle`,
  teamPrefix: 'Komanda ',
  colors: { yellow: 'Dzeltenie', red: 'Sarkanie' },
  outcomes: {
    W: { letter: 'U', name: 'Uzvara' },
    D: { letter: 'N', name: 'Neizšķirts' },
    L: { letter: 'Z', name: 'Zaudējums' },
  },
  systems: { Ancient: 'Vecā sistēma', Positional: 'Jaunā sistēma' },
  unknown: 'Nezināms spēlētājs',
  goals: n => count(n, 'vārtu', 'vārti', 'vārti'),
  assists: n =>
    count(
      n,
      'rezultatīvu piespēļu',
      'rezultatīva piespēle',
      'rezultatīvas piespēles',
    ),
  games: n => count(n, 'spēļu', 'spēle', 'spēles'),
};
