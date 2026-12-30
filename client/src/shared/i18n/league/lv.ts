import { friendlyDay } from '@sfl/domain';
import { numberText, plural } from '../words';
import type { LeagueTexts } from './en';

const count = (n: number, zero: string, one: string, other: string) =>
  `${numberText(n)} ${plural('lv', n, { zero, one, other })}`;

export const LV: LeagueTexts = {
  game: number =>
    friendlyDay(Number(number)) ? 'Draudzības spēle' : `${number}. spēle`,
  teamPrefix: 'Komanda ',
  colors: { yellow: 'Dzeltenie', red: 'Sarkanie' },
  outcomes: {
    W: { letter: 'U', name: 'Uzvara' },
    D: { letter: 'N', name: 'Neizšķirts' },
    L: { letter: 'Z', name: 'Zaudējums' },
  },
  record: (won, draws, lost) => `${won} U · ${draws} N · ${lost} Z`,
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
  positions: {
    none: 'Bez pozīcijas',
    GK: 'Vārtsargs',
    DEF: 'Aizsargs',
    DS: 'Jūras puses aizsargs',
    DC: 'Centra aizsargs',
    DD: 'Kāpu puses aizsargs',
    MID: 'Pussargs',
    MS: 'Jūras puses pussargs',
    MH: 'Balsta pussargs',
    MC: 'Centra pussargs',
    MA: 'Uzbrūkošais pussargs',
    MD: 'Kāpu puses pussargs',
    FWD: 'Uzbrucējs',
    FS: 'Jūras puses uzbrucējs',
    FC: 'Centra uzbrucējs',
    FD: 'Kāpu puses uzbrucējs',
  },
  styleAxes: {
    goals: 'Vārti',
    assists: 'Rez. piespēles',
    headers: 'Ar galvu',
    wins: 'Uzvaras',
    mvp: 'MVP',
    presence: 'Dalība',
  },
  medals: { 1: 'Zelts', 2: 'Sudrabs', 3: 'Bronza' },
  mvpMedals: { 1: 'MVP zelts', 2: 'MVP sudrabs', 3: 'MVP bronza' },
  nextSaturday: day => `Nākamā sestdiena: ${day}.`,
  players: n => count(n, 'spēlētāju', 'spēlētājs', 'spēlētāji'),
  points: n => count(n, 'punktu', 'punkts', 'punkti'),
  formerUser: 'Bijušais dalībnieks',
  allTime: { name: 'Visas sezonas', inline: 'visas sezonas' },
};
