import { plural } from '@shared/i18n';
import type { PlayerTexts } from './en';

export const RU: PlayerTexts = {
  pair: {
    playoff: 'Матч плей-офф',
    calendar: game => `Матч ${game} по календарю`,
    notMet: 'Ещё не встречались',
    met: times =>
      `Встречались ${times} ${plural('ru', times, {
        one: 'раз',
        few: 'раза',
        many: 'раз',
        other: 'раза',
      })}`,
    games: n =>
      `${n} ${plural('ru', n, {
        one: 'матч',
        few: 'матча',
        many: 'матчей',
        other: 'матча',
      })} на двоих`,
    firstGame: 'для кого-то из двоих первый матч капитаном',
    waiting: game => `один из них ждёт с матча ${game}`,
    planned: 'первый и второй драфт чередуются до конца регулярного этапа',
    repeats: 'у одного из них драфт будет тот же, что в прошлый раз',
  },
  shift: {
    fresh: 'НОВ.',
    freshName: 'Впервые в таблице',
    same: 'То же место',
    up: places => `Вверх на ${places}`,
    down: places => `Вниз на ${places}`,
  },
  traits: { active: 'Активный', recentCaptain: 'Недавно был капитаном' },
  groups: { recent: 'Недавние', others: 'Остальные' },
  cards: {
    perDay: n => `${n} за матч`,
    injured: n => `травмы: ${n}`,
    first: n => `первые: ${n}`,
    winning: n => `победные: ${n}`,
    ofGoals: share => `${share} всех голов`,
    ranking: 'в таблице',
    streak: n => `лучшая серия: ${n}`,
  },
};
