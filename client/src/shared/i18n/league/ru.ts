import { plural } from '../words';
import type { LeagueTexts } from './en';

const count = (n: number, one: string, few: string, many: string) =>
  `${n} ${plural('ru', n, { one, few, many, other: few })}`;

export const RU: LeagueTexts = {
  game: number => `Матч ${number}`,
  teamPrefix: 'Команда ',
  colors: { yellow: 'Жёлтые', red: 'Красные' },
  outcomes: {
    W: { letter: 'В', name: 'Победа' },
    D: { letter: 'Н', name: 'Ничья' },
    L: { letter: 'П', name: 'Поражение' },
  },
  systems: { Ancient: 'Старая система', Positional: 'Новая система' },
  unknown: 'Неизвестный игрок',
  goals: n => count(n, 'гол', 'гола', 'голов'),
  assists: n => count(n, 'передача', 'передачи', 'передач'),
  games: n => count(n, 'матч', 'матча', 'матчей'),
};
