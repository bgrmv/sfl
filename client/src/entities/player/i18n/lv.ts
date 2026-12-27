import { plural } from '@shared/i18n';
import type { PlayerTexts } from './en';

export const LV: PlayerTexts = {
  pair: {
    playoff: 'Izslēgšanas spēle',
    calendar: game => `${game}. spēle pēc kalendāra`,
    notMet: 'Vēl nav tikušies',
    met: times =>
      `Tikušies ${times} ${plural('lv', times, {
        zero: 'reižu',
        one: 'reizi',
        other: 'reizes',
      })}`,
    games: n =>
      `abiem kopā ${n} ${plural('lv', n, {
        zero: 'spēļu',
        one: 'spēle',
        other: 'spēles',
      })}`,
    firstGame: 'vienam no abiem pirmā spēle kā kapteinim',
    waiting: game => `viens no viņiem gaida kopš ${game}. spēles`,
    planned: 'pirmais un otrais drafts mijas līdz regulārā posma beigām',
    repeats: 'vienam no viņiem drafts būs tāds pats kā iepriekšējā reizē',
  },
  shift: {
    fresh: 'JAUN.',
    freshName: 'Pirmo reizi tabulā',
    same: 'Tā pati vieta',
    up: places => `Uz augšu par ${places}`,
    down: places => `Uz leju par ${places}`,
  },
  traits: { active: 'Aktīvs', recentCaptain: 'Nesen bija kapteinis' },
  groups: { recent: 'Nesen spēlējuši', others: 'Pārējie' },
  cards: {
    perDay: n => `${n} vidēji spēlē`,
    injured: n => `traumas: ${n}`,
    first: n => `pirmie: ${n}`,
    winning: n => `uzvaras: ${n}`,
    ofGoals: share => `${share} no vārtiem`,
    ranking: 'tabulā',
    streak: n => `garākā sērija: ${n}`,
  },
};
