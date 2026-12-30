import { friendlyDay } from '@sfl/domain';
import { numberText, plural } from '../words';
import type { LeagueTexts } from './en';

const count = (n: number, one: string, few: string, many: string) =>
  `${numberText(n)} ${plural('ru', n, { one, few, many, other: few })}`;

export const RU: LeagueTexts = {
  game: number =>
    friendlyDay(Number(number)) ? 'Дружеская игра' : `Матч ${number}`,
  teamPrefix: 'Команда ',
  colors: { yellow: 'Жёлтые', red: 'Красные' },
  outcomes: {
    W: { letter: 'В', name: 'Победа' },
    D: { letter: 'Н', name: 'Ничья' },
    L: { letter: 'П', name: 'Поражение' },
  },
  record: (won, draws, lost) => `${won} В · ${draws} Н · ${lost} П`,
  systems: { Ancient: 'Старая система', Positional: 'Новая система' },
  unknown: 'Неизвестный игрок',
  goals: n => count(n, 'гол', 'гола', 'голов'),
  assists: n => count(n, 'передача', 'передачи', 'передач'),
  games: n => count(n, 'матч', 'матча', 'матчей'),
  positions: {
    none: 'Без позиции',
    GK: 'Вратарь',
    DEF: 'Защитник',
    DS: 'Морской защитник',
    DC: 'Центральный защитник',
    DD: 'Дюнный защитник',
    MID: 'Полузащитник',
    MS: 'Морской полузащитник',
    MH: 'Опорный полузащитник',
    MC: 'Центральный полузащитник',
    MA: 'Атакующий полузащитник',
    MD: 'Дюнный полузащитник',
    FWD: 'Нападающий',
    FS: 'Морской нападающий',
    FC: 'Центральный нападающий',
    FD: 'Дюнный нападающий',
  },
  styleAxes: {
    goals: 'Голы',
    assists: 'Передачи',
    headers: 'Головой',
    wins: 'Победы',
    mvp: 'MVP',
    presence: 'Участие',
  },
  medals: { 1: 'Золото', 2: 'Серебро', 3: 'Бронза' },
  mvpMedals: { 1: 'Золото MVP', 2: 'Серебро MVP', 3: 'Бронза MVP' },
  nextSaturday: day => `Ближайшая суббота: ${day}.`,
  players: n => count(n, 'игрок', 'игрока', 'игроков'),
  points: n => count(n, 'очко', 'очка', 'очков'),
  formerUser: 'Бывший участник',
  allTime: { name: 'Все сезоны', inline: 'все сезоны' },
};
