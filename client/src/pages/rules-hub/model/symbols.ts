import { ROLE_BONUS } from '@sfl/domain';
import { EnumPlayerPosition, EnumPlayerPositionDetail } from '@sfl/schemas';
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
  name: string;
}

export interface IconSymbol {
  icon: string;
  name: string;
  meaning: string;
  /** A colour of the theme, when the icon is coloured where it is used (medals). */
  tone?: 'gold' | 'silver' | 'bronze' | 'accent';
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

/** Directions inside a role: a pitch, attack up, the dot is the place. They do not change points. */
export const DETAIL_SYMBOLS: readonly DetailSymbol[] = [
  { role: R.Defender, detail: D.LeftBack, name: 'Левый защитник' },
  { role: R.Defender, detail: D.CentreBack, name: 'Центральный защитник' },
  { role: R.Defender, detail: D.RightBack, name: 'Правый защитник' },
  { role: R.Midfielder, detail: D.LeftMidfielder, name: 'Левый полузащитник' },
  {
    role: R.Midfielder,
    detail: D.DefensiveMidfielder,
    name: 'Опорный полузащитник',
  },
  {
    role: R.Midfielder,
    detail: D.CentralMidfielder,
    name: 'Центральный полузащитник',
  },
  {
    role: R.Midfielder,
    detail: D.AttackingMidfielder,
    name: 'Атакующий полузащитник',
  },
  {
    role: R.Midfielder,
    detail: D.RightMidfielder,
    name: 'Правый полузащитник',
  },
  { role: R.Forward, detail: D.LeftForward, name: 'Левый нападающий' },
  { role: R.Forward, detail: D.CentreForward, name: 'Центральный нападающий' },
  { role: R.Forward, detail: D.RightForward, name: 'Правый нападающий' },
];

/** The order of the tiles on this page; their texts and hints live in the kit (METRIC_TILES). */
export const METRIC_ORDER: readonly MetricTileKind[] = [
  'W',
  'D',
  'L',
  'pm',
  'wl',
];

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
    meaning: 'Как гол ногой: +1. Пенальти после удара головой — 2 гола.',
  },
  {
    icon: 'own-goal',
    name: 'Автогол',
    meaning: 'Гол в свои ворота: идёт в счёт соперника, −1 очко.',
  },
  {
    icon: 'assist',
    name: 'Передача',
    meaning: 'Партнёр забил после вашей передачи: +1, перед голом головой +2.',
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
    name: 'Переходящий (двойной) игрок',
    meaning:
      'При неравных составах играет за команду, владеющую мячом; бонуса роли нет.',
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
