import { METRIC_TEXTS, type MetricTexts } from '@shared/i18n/metrics';

/**
 * The catalog of the metrics (S10.109): one source for the icon and the systems of every number
 * the site shows; its name, description and example live in `@shared/i18n/metrics` in three
 * languages (S10.204). They follow GLOSSARY.md and docs/specs/halves.md («Исход, ± и баланс»).
 */
export type MetricKey =
  | 'points'
  | 'plusMinus'
  | 'balance'
  | 'outcome'
  | 'won'
  | 'draw'
  | 'lost'
  | 'injury'
  | 'record'
  | 'winRate'
  | 'form'
  | 'streak'
  | 'captainRecord'
  | 'games'
  | 'goals'
  | 'footGoals'
  | 'headers'
  | 'penalties'
  | 'assists'
  | 'ownGoals'
  | 'mvp'
  | 'medals'
  | 'firstGoal'
  | 'winningGoal'
  | 'place'
  | 'firstDraft'
  | 'secondDraft'
  | 'pointsPerGame'
  | 'strength'
  | 'strengthCareer';

/** The rating systems a metric is counted in: both alike, or each by its own rule. */
export type MetricSystems = 'both' | 'per-system' | 'Positional';

export interface MetricLook {
  key: MetricKey;
  /** A glyph for the button of the hint and the tiles; never the only clue. */
  icon: string;
  /** The `sfl-icon` drawn instead of the glyph where the kit has one (S10.127): no emoji. */
  svg?: string;
  systems: MetricSystems;
  /** The first season it exists in (the year its season ends), when it is not from the start. */
  since?: number;
  /** The words of the section Rules. */
  ru?: { short: string; name: string; hint: string };
}

export const METRICS: Record<MetricKey, MetricLook> = {
  points: {
    key: 'points',
    icon: '★',
    svg: 'mvp',
    systems: 'per-system',
  },
  plusMinus: {
    key: 'plusMinus',
    icon: '±',
    svg: 'plus-minus',
    systems: 'per-system',
    ru: {
      short: '±',
      name: 'Плюс-минус',
      hint: 'Разница голов, пока игрок на поле: голы его команды минус голы соперника. Размер исхода: 3:1 и 1:0 — обе W, но ± +2 и +1.',
    },
  },
  balance: {
    key: 'balance',
    icon: '⚖',
    svg: 'balance',
    systems: 'per-system',
    ru: {
      short: 'Баланс',
      name: 'Баланс',
      hint: 'Исход числом: победа +1, ничья 0, поражение −1, у переходящего — ±0,5 за тайм. Счёт не важен. Раньше назывался LR, подписывался W−L.',
    },
  },
  outcome: {
    key: 'outcome',
    icon: '◐',
    systems: 'per-system',
  },
  won: {
    key: 'won',
    icon: 'W',
    systems: 'per-system',
    ru: {
      short: 'W',
      name: 'Победа',
      hint: 'Команда игрока выиграла матч или тайм.',
    },
  },
  draw: {
    key: 'draw',
    icon: 'D',
    systems: 'per-system',
    ru: { short: 'D', name: 'Ничья', hint: 'Счёт равный.' },
  },
  lost: {
    key: 'lost',
    icon: 'L',
    systems: 'per-system',
    ru: { short: 'L', name: 'Поражение', hint: 'Команда игрока проиграла.' },
  },
  injury: {
    key: 'injury',
    icon: '✚',
    svg: 'injury',
    systems: 'Positional',
    since: 2027,
    ru: {
      short: '✚',
      name: 'Травма',
      hint: 'Только в новой системе: травма до конца первого тайма. Был на матче, но победил ли — сказать нельзя.',
    },
  },
  record: {
    key: 'record',
    icon: '#',
    systems: 'per-system',
  },
  winRate: {
    key: 'winRate',
    icon: '%',
    systems: 'per-system',
  },
  form: {
    key: 'form',
    icon: '▮',
    systems: 'per-system',
  },
  streak: {
    key: 'streak',
    icon: '↗',
    svg: 'chance',
    systems: 'per-system',
  },
  captainRecord: {
    key: 'captainRecord',
    icon: 'C',
    svg: 'captain',
    systems: 'per-system',
  },
  games: {
    key: 'games',
    icon: '◷',
    svg: 'clock',
    systems: 'both',
  },
  goals: {
    key: 'goals',
    icon: '⚽',
    svg: 'goal',
    systems: 'both',
  },
  footGoals: {
    key: 'footGoals',
    icon: '⚽',
    svg: 'goal',
    systems: 'both',
  },
  headers: {
    key: 'headers',
    icon: '⬆',
    svg: 'goal-head',
    systems: 'both',
  },
  penalties: {
    key: 'penalties',
    icon: '◎',
    systems: 'Positional',
    since: 2027,
  },
  assists: {
    key: 'assists',
    icon: '↪',
    svg: 'assist',
    systems: 'both',
  },
  ownGoals: {
    key: 'ownGoals',
    icon: '⊘',
    svg: 'own-goal',
    systems: 'Positional',
    since: 2027,
  },
  mvp: {
    key: 'mvp',
    icon: '♛',
    svg: 'trophy',
    systems: 'both',
  },
  medals: {
    key: 'medals',
    icon: '🥇',
    svg: 'medal-1',
    systems: 'both',
    since: 2027,
  },
  firstGoal: {
    key: 'firstGoal',
    icon: '①',
    systems: 'both',
  },
  winningGoal: {
    key: 'winningGoal',
    icon: '◎',
    systems: 'both',
  },
  place: {
    key: 'place',
    icon: '#',
    svg: 'podium',
    systems: 'per-system',
  },
  firstDraft: {
    key: 'firstDraft',
    icon: '1',
    systems: 'both',
  },
  secondDraft: {
    key: 'secondDraft',
    icon: '2',
    systems: 'both',
  },
  pointsPerGame: {
    key: 'pointsPerGame',
    icon: '⌀',
    systems: 'per-system',
  },
  strength: {
    key: 'strength',
    icon: '▦',
    svg: 'season',
    systems: 'per-system',
    ru: {
      short: 'Сила · сезон',
      name: 'Сила за период',
      hint: 'Ожидаемые очки за игру за выбранный сезон или игры: (очки + 5 · среднее лиги) / (игры + 5), игра с травмой — половина. Мало игр — ближе к среднему лиги.',
    },
  },
  strengthCareer: {
    key: 'strengthCareer',
    icon: '▤',
    svg: 'career',
    systems: 'per-system',
    ru: {
      short: 'Сила · карьера',
      name: 'Сила за карьеру',
      hint: 'Сила за всю карьеру: её берёт прогноз следующего матча.',
    },
  },
};

export type MetricInfo = MetricLook & MetricTexts;

/** A metric with its words in the language of the page: read it in a `computed` or a template. */
export const metricInfo = (key: MetricKey): MetricInfo => ({
  ...METRICS[key],
  ...METRIC_TEXTS()[key],
});

/** What a hint says of a metric in a system: the rule of that system when the systems differ. */
export const metricRule = (
  key: MetricKey,
  system: 'Ancient' | 'Positional',
): string | null => METRIC_TEXTS()[key].bySystem?.[system] ?? null;
