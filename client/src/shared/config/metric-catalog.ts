/**
 * The catalog of the metrics (S10.109): one source for the short name, the full name, the
 * icon, the description and an example of every number the site shows. The texts follow
 * GLOSSARY.md and docs/specs/halves.md («Исход, ± и баланс»); the site speaks English, the
 * section Rules Russian (`ru`).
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

export interface MetricInfo {
  key: MetricKey;
  /** What a column or a tile shows. */
  short: string;
  name: string;
  /** A glyph for the button of the hint and the tiles; never the only clue. */
  icon: string;
  /** The `sfl-icon` drawn instead of the glyph where the kit has one (S10.127): no emoji. */
  svg?: string;
  description: string;
  example: string;
  systems: MetricSystems;
  /** The rule of each system when they differ (`per-system`). */
  bySystem?: { Ancient: string; Positional: string };
  /** The first season it exists in (the year its season ends), when it is not from the start. */
  since?: number;
  /** The words of the section Rules. */
  ru?: { short: string; name: string; hint: string };
}

const WHOLE_GAME =
  'For a player who played the whole game for one team it comes from the result of the whole game.';

export const METRICS: Record<MetricKey, MetricInfo> = {
  points: {
    key: 'points',
    short: 'Points',
    name: 'Points',
    icon: '★',
    svg: 'mvp',
    description:
      'What goes into the rating: +1 an assist (+2 before a header), +1 a goal by foot or a penalty, +2 a header; −1 an own goal in Positional.',
    example: 'A header and an assist: 2 + 1 = 3 points.',
    systems: 'per-system',
    bySystem: {
      Ancient:
        'Ancient: goals and assists only; a win, a draw or a loss gives nothing. It knows no own goals.',
      Positional:
        'Positional: −1 an own goal, plus the bonus of the position for the result: GK ±4, DEF ±3, MID ±2, FWD ±1, a draw +0.5. From S26/27 each half gives half the bonus of its position.',
    },
  },
  plusMinus: {
    key: 'plusMinus',
    short: '+/−',
    name: 'Plus-minus',
    icon: '±',
    svg: 'plus-minus',
    description: `Goals of the team minus goals of the rival: how big the outcome was. ${WHOLE_GAME}`,
    example: 'Won 3:1: +2. Won 1:0: +1, the outcome is W in both.',
    systems: 'per-system',
    bySystem: {
      Ancient:
        'Ancient: over the whole game; a transfer player sums his halves, each for the team he played it for.',
      Positional:
        'Positional: from S26/27 only the halves played; a transfer player sums his halves.',
    },
    ru: {
      short: '±',
      name: 'Плюс-минус',
      hint: 'Разница голов, пока игрок на поле: голы его команды минус голы соперника. Размер исхода: 3:1 и 1:0 — обе W, но ± +2 и +1.',
    },
  },
  balance: {
    key: 'balance',
    short: 'Balance',
    name: 'Balance',
    icon: '⚖',
    svg: 'balance',
    description: `The outcome as a number: a win +1, a draw 0, a loss −1; the score does not matter. ${WHOLE_GAME} Formerly LR.`,
    example: 'Won 3:1 and won 1:0: +1 each.',
    systems: 'per-system',
    bySystem: {
      Ancient:
        'Ancient: by the game; a transfer player ±0.5 for each of his halves.',
      Positional:
        'Positional: a transfer player and an injured one ±0.5 for each half played; a whole game for one team ±1.',
    },
    ru: {
      short: 'Баланс',
      name: 'Баланс',
      hint: 'Исход числом: победа +1, ничья 0, поражение −1, у переходящего — ±0,5 за тайм. Счёт не важен. Раньше назывался LR, подписывался W−L.',
    },
  },
  outcome: {
    key: 'outcome',
    short: 'Outcome',
    name: 'Outcome',
    icon: '◐',
    description: `What a game means for the player: W, D, L or Injured. ${WHOLE_GAME} Every game counts as played.`,
    example: 'Red won 3:1: W for every player of Red.',
    systems: 'per-system',
    bySystem: {
      Ancient:
        'Ancient: the result of his team; an injury changes nothing; a transfer player by the sign of the balance of his halves.',
      Positional:
        'Positional: an injured or a transfer player by the halves played; no half finished: Injured.',
    },
  },
  won: {
    key: 'won',
    short: 'W',
    name: 'Won',
    icon: 'W',
    description:
      'The team of the player won the game (or, by his halves, he won more halves than he lost).',
    example: 'Red won 3:1.',
    systems: 'per-system',
    ru: {
      short: 'W',
      name: 'Победа',
      hint: 'Команда игрока выиграла матч или тайм.',
    },
  },
  draw: {
    key: 'draw',
    short: 'D',
    name: 'Draw',
    icon: 'D',
    description: 'The score was level.',
    example: '2:2.',
    systems: 'per-system',
    ru: { short: 'D', name: 'Ничья', hint: 'Счёт равный.' },
  },
  lost: {
    key: 'lost',
    short: 'L',
    name: 'Lost',
    icon: 'L',
    description: 'The team of the player lost the game.',
    example: 'Red lost 1:2.',
    systems: 'per-system',
    ru: { short: 'L', name: 'Поражение', hint: 'Команда игрока проиграла.' },
  },
  injury: {
    key: 'injury',
    short: '✚',
    name: 'Injured',
    icon: '✚',
    svg: 'injury',
    description:
      'Positional only: injured before he finished a half. He was at the game, but nobody can say whether he won.',
    example: 'Injured in the 1st half of a game Red lost: Injured, not L.',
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
    short: 'W · D · L',
    name: 'Record',
    icon: '#',
    description:
      'How many games of each outcome in the season, in the chosen system.',
    example: '7 W · 2 D · 1 L · 1 injured.',
    systems: 'per-system',
  },
  winRate: {
    key: 'winRate',
    short: 'Win %',
    name: 'Win rate',
    icon: '%',
    description: 'Wins of all the games played, in the chosen system.',
    example: '7 wins of 10 games: 70%.',
    systems: 'per-system',
  },
  form: {
    key: 'form',
    short: 'Form',
    name: 'Form',
    icon: '▮',
    description:
      'The outcomes of the last five games, the newest on the right; ✚ is an injury.',
    example: 'WWDL✚.',
    systems: 'per-system',
  },
  streak: {
    key: 'streak',
    short: 'Streak',
    name: 'Streak',
    icon: '↗',
    svg: 'chance',
    description:
      'The most games in a row with the same outcome; an injury breaks it.',
    example: 'W W W D: a streak of 3 wins.',
    systems: 'per-system',
  },
  captainRecord: {
    key: 'captainRecord',
    short: 'Captain W%',
    name: 'Captain record',
    icon: 'C',
    svg: 'captain',
    description:
      'The outcomes of the games he captained, in the chosen system. A captain is never a transfer player.',
    example: '6 wins of 8 games as captain: 75%.',
    systems: 'per-system',
  },
  games: {
    key: 'games',
    short: 'Days',
    name: 'Games played',
    icon: '◷',
    svg: 'clock',
    description:
      'Published games the player played; an injured or a transfer player counts too.',
    example: '12 Saturdays: 12.',
    systems: 'both',
  },
  goals: {
    key: 'goals',
    short: 'Goals',
    name: 'Goals',
    icon: '⚽',
    svg: 'goal',
    description:
      'Goals by foot, by head and from the penalty spot; own goals apart.',
    example: '2 by foot and a header: 3.',
    systems: 'both',
  },
  footGoals: {
    key: 'footGoals',
    short: 'Foot',
    name: 'Goals by foot',
    icon: '⚽',
    svg: 'goal',
    description: 'Ordinary goals: +1 point each.',
    example: '3 goals by foot: 3 points.',
    systems: 'both',
  },
  headers: {
    key: 'headers',
    short: 'Headers',
    name: 'Headers',
    icon: '⬆',
    svg: 'goal-head',
    description:
      'Goals by head: +2 points each, and +2 for the assist before it.',
    example: '2 headers: 4 points.',
    systems: 'both',
  },
  penalties: {
    key: 'penalties',
    short: 'Pen',
    name: 'Penalties',
    icon: '◎',
    description:
      'Goals from the penalty spot: +1 point each, like a goal by foot. Recorded from S26/27.',
    example: '2 penalties: 2 points.',
    systems: 'Positional',
    since: 2027,
  },
  assists: {
    key: 'assists',
    short: 'Assists',
    name: 'Assists',
    icon: '↪',
    svg: 'assist',
    description:
      'Passes before a goal of his team: +1 point, +2 before a header.',
    example: 'A cross for a header: 1 assist, 2 points.',
    systems: 'both',
  },
  ownGoals: {
    key: 'ownGoals',
    short: 'OG',
    name: 'Own goals',
    icon: '⊘',
    svg: 'own-goal',
    description: 'Goals into his own net: −1 point each. Recorded from S26/27.',
    example: '1 own goal: −1.',
    systems: 'Positional',
    since: 2027,
  },
  mvp: {
    key: 'mvp',
    short: 'MVP',
    name: 'MVP',
    icon: '♛',
    svg: 'trophy',
    description: 'Best player of the game, chosen by the organizer.',
    example: 'MVP in 3 games: 3.',
    systems: 'both',
  },
  medals: {
    key: 'medals',
    short: 'Medals',
    name: 'MVP medals',
    icon: '🥇',
    svg: 'medal-1',
    description:
      'From S26/27 the MVP of a game has a place: gold, silver, bronze.',
    example: '1 gold, 2 silver.',
    systems: 'both',
    since: 2027,
  },
  firstGoal: {
    key: 'firstGoal',
    short: '1st goal',
    name: 'First goal',
    icon: '①',
    description:
      'The first goal of the game, from the goal order; gives no points yet.',
    example: 'Scored 1:0: a first goal.',
    systems: 'both',
  },
  winningGoal: {
    key: 'winningGoal',
    short: 'Winner',
    name: 'Winning goal',
    icon: '◎',
    description:
      'The goal that put the winners one goal ahead of the final score of the losers, from the goal order; no winning goal in a draw; gives no points yet.',
    example: '3:1: the second goal of the winners (2:1).',
    systems: 'both',
  },
  place: {
    key: 'place',
    short: '#',
    name: 'Place',
    icon: '#',
    svg: 'podium',
    description:
      'Place in the table by points of the chosen system, equal points share it; the arrow is the change since the previous game.',
    example: '▲2: two places up.',
    systems: 'per-system',
  },
  firstDraft: {
    key: 'firstDraft',
    short: '1st draft',
    name: 'First draft',
    icon: '1',
    description: 'Games where his team picked first in the draft.',
    example: '5 of 8 games as the first draft.',
    systems: 'both',
  },
  secondDraft: {
    key: 'secondDraft',
    short: '2nd draft',
    name: 'Second draft',
    icon: '2',
    description: 'Games where his team picked second in the draft.',
    example: '3 of 8 games as the second draft.',
    systems: 'both',
  },
  pointsPerGame: {
    key: 'pointsPerGame',
    short: 'Pts / game',
    name: 'Points per game',
    icon: '⌀',
    description: 'Points of the chosen system divided by the games played.',
    example: '30 points in 12 games: 2.5.',
    systems: 'per-system',
  },
  strength: {
    key: 'strength',
    short: 'Season',
    name: 'Strength in the period',
    icon: '▦',
    svg: 'season',
    description:
      'Expected points per game over the chosen season or games: (points + 5 · league mean) / (games + 5), a game with an injury counts half. Few games pull it to the mean of the league. The forecast of a game stands on the same formula.',
    example:
      '20 points in 10 games, a league mean of 1.5: (20 + 7.5) / 15 = 1.83.',
    systems: 'per-system',
    ru: {
      short: 'Сила · сезон',
      name: 'Сила за период',
      hint: 'Ожидаемые очки за игру за выбранный сезон или игры: (очки + 5 · среднее лиги) / (игры + 5), игра с травмой — половина. Мало игр — ближе к среднему лиги.',
    },
  },
  strengthCareer: {
    key: 'strengthCareer',
    short: 'Career',
    name: 'Strength in the career',
    icon: '▤',
    svg: 'career',
    description:
      'The strength over the whole career: what the forecast of the next game takes for this player.',
    example:
      '60 points in 30 games, a league mean of 1.5: (60 + 7.5) / 35 = 1.93.',
    systems: 'per-system',
    ru: {
      short: 'Сила · карьера',
      name: 'Сила за карьеру',
      hint: 'Сила за всю карьеру: её берёт прогноз следующего матча.',
    },
  },
};

/** What a hint says of a metric in a system: the rule of that system when the systems differ. */
export function metricRule(
  key: MetricKey,
  system: 'Ancient' | 'Positional',
): string | null {
  return METRICS[key].bySystem?.[system] ?? null;
}
