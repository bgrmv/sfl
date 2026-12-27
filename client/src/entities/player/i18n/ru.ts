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
};
