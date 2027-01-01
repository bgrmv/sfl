import { ROLE_BONUS } from '@sfl/domain';
import {
  EnumPlayerPosition,
  EnumPlayerPositionDetail,
  POSITION_DETAILS,
  type PositionSide,
} from '@sfl/schemas';
import { METRICS, type MetricKey } from '@shared/config/metric-catalog';
import { type RuleMarkKind, type MetricTileKind } from '@shared/ui/kit';

const R = EnumPlayerPosition;
const D = EnumPlayerPositionDetail;

export interface RoleSymbol {
  role: EnumPlayerPosition;
  name: string;
  meaning: string;
}

export interface DetailSymbol {
  role: EnumPlayerPosition;
  detail: EnumPlayerPositionDetail;
  /** Two letters: `DS`, `MH`. */
  code: string;
  /** The short form: `DEF · SEA`. */
  short: string;
  name: string;
  nameEn: string;
}

export interface SideSymbol {
  side: PositionSide;
  /** A position whose tile shows the colour of the side. */
  role: EnumPlayerPosition;
  detail: EnumPlayerPositionDetail;
  name: string;
  meaning: string;
}

export interface IconSymbol {
  icon: string;
  name: string;
  meaning: string;
  /** A colour of the theme, when the icon is coloured where it is used (medals). */
  tone?: 'gold' | 'silver' | 'bronze' | 'draw' | 'accent';
}

export interface MarkSymbol<K extends string> {
  kind: K;
  name: string;
  meaning: string;
}

const signedBonus = (role: EnumPlayerPosition) => `±${ROLE_BONUS[role]}`;

export const ROLE_SYMBOLS: readonly RoleSymbol[] = [
  {
    role: R.Goalkeeper,
    name: 'Вратарь',
    meaning: `В POSITIONAL ${signedBonus(R.Goalkeeper)} за результат матча: шансов забить мало, результат — главное.`,
  },
  {
    role: R.Defender,
    name: 'Защитник',
    meaning: `${signedBonus(R.Defender)} за результат: защищает счёт, забивает редко.`,
  },
  {
    role: R.Midfielder,
    name: 'Полузащитник',
    meaning: `${signedBonus(R.Midfielder)} за результат: и атакует, и защищается.`,
  },
  {
    role: R.Forward,
    name: 'Нападающий',
    meaning: `${signedBonus(R.Forward)} за результат: очки приносят голы и передачи.`,
  },
];

/** Directions inside a role (ADR 0032): from the catalogue of `@sfl/schemas`, sea, centre, dune. */
export const DETAIL_SYMBOLS: readonly DetailSymbol[] = POSITION_DETAILS.map(
  d => ({
    role: d.role,
    detail: d.code,
    code: d.short,
    short: `${d.role} · ${d.code}`,
    name: d.nameRu,
    nameEn: d.name,
  }),
);

/** The colour of the cell of the direction: the side of the pitch, it stays when the teams change ends. */
export const SIDE_SYMBOLS: readonly SideSymbol[] = [
  {
    side: 'sea',
    role: R.Midfielder,
    detail: D.Sea,
    name: 'Море — синий',
    meaning: 'Сторона поля у моря: MS — морской полузащитник.',
  },
  {
    side: 'center',
    role: R.Midfielder,
    detail: D.Center,
    name: 'Центр — светлый',
    meaning: 'Центр поля: C — центр, H — опорный, A — атакующий.',
  },
  {
    side: 'dune',
    role: R.Midfielder,
    detail: D.Dune,
    name: 'Дюна — песочный',
    meaning: 'Сторона поля у дюны: MD — дюнный полузащитник.',
  },
];

/** The order of the tiles on this page; their texts and hints live in the kit (METRIC_TILES). */
export const METRIC_ORDER: readonly MetricTileKind[] = [
  'W',
  'D',
  'L',
  'pm',
  'wl',
];

/** The numbers of a player behind icons (S10.127): the selects of the wizard and the draft. */
export const STAT_SYMBOLS: readonly (IconSymbol & { key: MetricKey })[] = (
  [
    [
      'place',
      'Место',
      'Место в рейтинге: по очкам выбранной системы, при равенстве — по голам.',
    ],
    ['games', 'Игры', 'Сколько матчей сыграно за период.'],
    ['points', 'Очки', 'Очки рейтинга в выбранной системе счёта.'],
    ['goals', 'Голы', 'Голы ногой, головой и с пенальти.'],
    [
      'assists',
      'Передачи',
      'Передачи на гол; на гол головой передача весит 2.',
    ],
    [
      'plusMinus',
      'Плюс-минус',
      'Голы команды минус голы соперника, пока игрок на поле.',
    ],
    [
      'balance',
      'Баланс',
      'Исход числом: победа +1, ничья 0, поражение −1. Раньше LR.',
    ],
    [
      'strength',
      'Сила за сезон',
      'Ожидаемые очки за игру за выбранный сезон или игры: (очки + 5 · среднее лиги) / (игры + 5). Колонка в STATS.',
    ],
    [
      'strengthCareer',
      'Сила за карьеру',
      'То же за всю карьеру. Прогноз матча берёт прошлый сезон и сыгранные матчи этого. Колонка в STATS.',
    ],
  ] as const
).map(([key, name, meaning]) => ({
  key,
  icon: METRICS[key].svg ?? METRICS[key].icon,
  name,
  meaning,
}));

export const EVENT_SYMBOLS: readonly IconSymbol[] = [
  { icon: 'goal', name: 'Гол ногой', meaning: '1 гол в счёт матча, +1 очко.' },
  {
    icon: 'goal-head',
    name: 'Гол головой',
    meaning: '2 гола в счёт матча, +2 очка. Передача на него тоже весит 2.',
  },
  {
    icon: 'penalty',
    name: 'Пенальти',
    meaning: 'Как гол ногой: +1. Нарушили при игре головой — 2 гола и +2 очка.',
  },
  {
    icon: 'own-goal',
    name: 'Автогол',
    meaning:
      'Гол в свои ворота: идёт в счёт соперника, −1 очко. После удара головой — 2 гола и −2 очка.',
  },
  {
    icon: 'assist',
    name: 'Передача',
    meaning:
      'Партнёр забил после вашей передачи: +1, перед голом головой +2. Так же считаются последнее касание перед автоголом и нарушение на вас перед пенальти.',
  },
  { icon: 'score', name: 'Счёт', meaning: 'Счёт матча или тайма.' },
  {
    icon: 'chance',
    name: 'Динамика',
    meaning: 'Как менялся показатель от матча к матчу.',
  },
];

export const PEOPLE_SYMBOLS: readonly IconSymbol[] = [
  {
    icon: 'captain',
    name: 'Капитан',
    meaning: 'Выбирает игроков на драфте и решает спорные эпизоды.',
    tone: 'accent',
  },
  {
    icon: 'dual',
    name: 'Переходящий игрок (игрок-трансфер)',
    meaning:
      'В перерыве перешёл в другую команду: 1-й тайм за одну, 2-й за другую; ±, LR и бонус — по таймам.',
  },
  {
    icon: 'remove-player',
    name: 'Убран из состава',
    meaning:
      'Игрок убран из состава команды; в обзоре игры отмечает того, кого в составе больше нет.',
  },
  { icon: 'crest', name: 'Команда', meaning: 'Щит в цвете команды матча.' },
  { icon: 'players', name: 'Игроки', meaning: 'Список игроков, состав.' },
  {
    icon: 'mvp',
    name: 'MVP',
    meaning: 'Лучший игрок матча по голосованию.',
    tone: 'accent',
  },
  {
    icon: 'medal-1',
    name: '1-е место',
    meaning: 'Золото: номер места написан на медали.',
    tone: 'gold',
  },
  { icon: 'medal-2', name: '2-е место', meaning: 'Серебро.', tone: 'silver' },
  { icon: 'medal-3', name: '3-е место', meaning: 'Бронза.', tone: 'bronze' },
  {
    icon: 'draw',
    name: 'Ничья',
    meaning: 'Рукопожатие: матч закончился вничью, победителя нет.',
    tone: 'draw',
  },
];

export const MARK_SYMBOLS: readonly MarkSymbol<RuleMarkKind>[] = [
  {
    kind: 'question',
    name: 'Ждёт решения',
    meaning: 'Правила нет или оно спорное: число может поменяться.',
  },
  {
    kind: 'warning',
    name: 'Код расходится с правилом',
    meaning: 'Правило принято, код его ещё не выполняет.',
  },
  {
    kind: 'note',
    name: 'Особенность',
    meaning: 'Число верное, но его надо понимать.',
  },
];
