import type { MetricKey } from '@shared/config/metric-catalog';

export interface MetricTexts {
  /** What a column or a tile shows. */
  short: string;
  name: string;
  description: string;
  example: string;
  /** The rule of each system when they differ (`per-system`). */
  bySystem?: { Ancient: string; Positional: string };
}

const WHOLE_GAME =
  'For a player who played the whole game for one team it comes from the result of the whole game.';

export const EN: Record<MetricKey, MetricTexts> = {
  points: {
    short: 'Points',
    name: 'Points',
    description:
      'What goes into the rating: +1 an assist (+2 before a header), +1 a goal by foot or a penalty, +2 a header; −1 an own goal in Positional. A penalty or an own goal after a header counts double.',
    example: 'A header and an assist: 2 + 1 = 3 points.',
    bySystem: {
      Ancient:
        'Ancient: goals and assists only; a win, a draw or a loss gives nothing. It knows no own goals.',
      Positional:
        'Positional: −1 an own goal, plus the bonus of the position for the result: GK ±4, DEF ±3, MID ±2, FWD ±1, a draw +0.5. From S26/27 each half gives half the bonus of its position.',
    },
  },
  plusMinus: {
    short: '+/−',
    name: 'Plus-minus',
    description: `Goals of the team minus goals of the rival: how big the outcome was. ${WHOLE_GAME}`,
    example: 'Won 3:1: +2. Won 1:0: +1, the outcome is W in both.',
    bySystem: {
      Ancient:
        'Ancient: over the whole game; a transfer player sums his halves, each for the team he played it for.',
      Positional:
        'Positional: from S26/27 only the halves played; a transfer player sums his halves.',
    },
  },
  balance: {
    short: 'Balance',
    name: 'Balance',
    description: `The outcome as a number: a win +1, a draw 0, a loss −1; the score does not matter. ${WHOLE_GAME} Formerly LR.`,
    example: 'Won 3:1 and won 1:0: +1 each.',
    bySystem: {
      Ancient:
        'Ancient: by the game; a transfer player ±0.5 for each of his halves.',
      Positional:
        'Positional: a transfer player and an injured one ±0.5 for each half played; a whole game for one team ±1.',
    },
  },
  outcome: {
    short: 'Outcome',
    name: 'Outcome',
    description: `What a game means for the player: W, D, L or Injured. ${WHOLE_GAME} Every game counts as played.`,
    example: 'Red won 3:1: W for every player of Red.',
    bySystem: {
      Ancient:
        'Ancient: the result of his team; an injury changes nothing; a transfer player by the sign of the balance of his halves.',
      Positional:
        'Positional: an injured or a transfer player by the halves played; no half finished: Injured.',
    },
  },
  won: {
    short: 'W',
    name: 'Won',
    description:
      'The team of the player won the game (or, by his halves, he won more halves than he lost).',
    example: 'Red won 3:1.',
  },
  draw: {
    short: 'D',
    name: 'Draw',
    description: 'The score was level.',
    example: '2:2.',
  },
  lost: {
    short: 'L',
    name: 'Lost',
    description: 'The team of the player lost the game.',
    example: 'Red lost 1:2.',
  },
  injury: {
    short: '✚',
    name: 'Injured',
    description:
      'Positional only: injured before he finished a half. He was at the game, but nobody can say whether he won.',
    example: 'Injured in the 1st half of a game Red lost: Injured, not L.',
  },
  record: {
    short: 'W · D · L',
    name: 'Record',
    description:
      'How many games of each outcome in the season, in the chosen system.',
    example: '7 W · 2 D · 1 L · 1 injured.',
  },
  winRate: {
    short: 'Win %',
    name: 'Win rate',
    description: 'Wins of all the games played, in the chosen system.',
    example: '7 wins of 10 games: 70%.',
  },
  form: {
    short: 'Form',
    name: 'Form',
    description:
      'The outcomes of the last five games, the newest on the right; ✚ is an injury.',
    example: 'WWDL✚.',
  },
  streak: {
    short: 'Streak',
    name: 'Streak',
    description:
      'The most games in a row with the same outcome; an injury breaks it.',
    example: 'W W W D: a streak of 3 wins.',
  },
  captainRecord: {
    short: 'Captain W%',
    name: 'Captain record',
    description:
      'The outcomes of the games he captained, in the chosen system. A captain is never a transfer player.',
    example: '6 wins of 8 games as captain: 75%.',
  },
  games: {
    short: 'Days',
    name: 'Games played',
    description:
      'Published games the player played; an injured or a transfer player counts too.',
    example: '12 Saturdays: 12.',
  },
  goals: {
    short: 'Goals',
    name: 'Goals',
    description:
      'Goals by foot, by head and from the penalty spot; own goals apart.',
    example: '2 by foot and a header: 3.',
  },
  footGoals: {
    short: 'Foot',
    name: 'Goals by foot',
    description: 'Ordinary goals: +1 point each.',
    example: '3 goals by foot: 3 points.',
  },
  headers: {
    short: 'Headers',
    name: 'Headers',
    description:
      'Goals by head: +2 points each, and +2 for the assist before it.',
    example: '2 headers: 4 points.',
  },
  penalties: {
    short: 'Pen',
    name: 'Penalties',
    description:
      'Goals from the penalty spot: +1 point each, like a goal by foot, +2 when the foul stopped a header. Recorded from S26/27.',
    example: '2 penalties: 2 points.',
  },
  assists: {
    short: 'Assists',
    name: 'Assists',
    description:
      'Passes before a goal of his team: +1 point, +2 before a header. The last touch before an own goal and a foul on him before a penalty count too.',
    example: 'A cross for a header: 1 assist, 2 points.',
  },
  ownGoals: {
    short: 'OG',
    name: 'Own goals',
    description:
      'Goals into his own net: −1 point each, −2 after a header. Recorded from S26/27.',
    example: '1 own goal: −1.',
  },
  mvp: {
    short: 'MVP',
    name: 'MVP',
    description: 'Best player of the game, chosen by the organizer.',
    example: 'MVP in 3 games: 3.',
  },
  medals: {
    short: 'Medals',
    name: 'MVP medals',
    description:
      'From S26/27 the MVP of a game has a place: gold, silver, bronze.',
    example: '1 gold, 2 silver.',
  },
  firstGoal: {
    short: '1st goal',
    name: 'First goal',
    description:
      'The first goal of the game, from the goal order; gives no points yet.',
    example: 'Scored 1:0: a first goal.',
  },
  winningGoal: {
    short: 'Winner',
    name: 'Winning goal',
    description:
      'The goal that put the winners one goal ahead of the final score of the losers, from the goal order; no winning goal in a draw; gives no points yet.',
    example: '3:1: the second goal of the winners (2:1).',
  },
  place: {
    short: '#',
    name: 'Place',
    description:
      'Place in the table by points of the chosen system, equal points share it; the arrow is the change since the previous game.',
    example: '▲2: two places up.',
  },
  firstDraft: {
    short: '1st draft',
    name: 'First draft',
    description: 'Games where his team picked first in the draft.',
    example: '5 of 8 games as the first draft.',
  },
  secondDraft: {
    short: '2nd draft',
    name: 'Second draft',
    description: 'Games where his team picked second in the draft.',
    example: '3 of 8 games as the second draft.',
  },
  pointsPerGame: {
    short: 'Pts / game',
    name: 'Points per game',
    description: 'Points of the chosen system divided by the games played.',
    example: '30 points in 12 games: 2.5.',
  },
  strength: {
    short: 'Season',
    name: 'Strength in the period',
    description:
      'Expected points per game over the chosen season or games: (points + 5 · league mean) / (games + 5), a game with an injury counts half. Few games pull it to the mean of the league. The forecast of a game stands on the same formula.',
    example:
      '20 points in 10 games, a league mean of 1.5: (20 + 7.5) / 15 = 1.83.',
  },
  strengthCareer: {
    short: 'Career',
    name: 'Strength in the career',
    description:
      'The strength over the whole career. The forecast of a game takes another one: the previous season and the games played in this one.',
    example:
      '60 points in 30 games, a league mean of 1.5: (60 + 7.5) / 35 = 1.93.',
  },
};
