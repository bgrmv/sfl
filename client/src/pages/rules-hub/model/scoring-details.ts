import {
  HALVES_SINCE_SEASON,
  POSITIONAL_DRAW_POINTS,
  ROLE_BONUS,
  halfBonus,
  playerPointsBreakdown,
  type EnumPlayerPosition,
} from '@sfl/domain';
import { EXAMPLES, gameOf } from '@sfl/domain/halves-examples';
import type { RuleMarkKind } from '@shared/ui/kit';
import { ROLES, ROLE_TITLE } from './scoring-short';

/*
 * The details for organisers in English (S10.196). The Russian twin is in `ui/scoring-full.ts`
 * until its flag goes; a test compares the numbers of both lists.
 */

export type DetailSystem = 'Ancient' | 'Positional' | 'Both systems';

/** The bonus of a role: the whole game and one half, by the result. */
export const DETAIL_BONUS: {
  role: EnumPlayerPosition;
  title: string;
  game: number[];
  half: number[];
}[] = ROLES.map(role => ({
  role,
  title: ROLE_TITLE[role],
  game: [ROLE_BONUS[role], POSITIONAL_DRAW_POINTS, -ROLE_BONUS[role]],
  half: [
    halfBonus(role, 'won'),
    halfBonus(role, 'draw'),
    halfBonus(role, 'lost'),
  ],
}));

/** The outcome of a game for a player, case by case (QP-02). */
export const DETAIL_OUTCOMES: {
  case: string;
  example: string;
  ancient: string;
  positional: string;
}[] = [
  {
    case: 'The whole game for Red, Red won 3:1',
    example: 'H-01',
    ancient: 'W',
    positional: 'W',
  },
  {
    case: 'Injured in the 1st half, Red lost 1:2',
    example: 'H-07',
    ancient: 'L',
    positional: 'Injured',
  },
  {
    case: 'Injured in the 2nd half, Red won 3:1',
    example: 'H-06',
    ancient: 'W',
    positional: 'W',
  },
  {
    case: 'Injured at half-time after winning the 1st half, the game ended 1:1',
    example: 'H-08',
    ancient: 'D',
    positional: 'W',
  },
  {
    case: 'A transfer who won both halves, Red won the game 2:1',
    example: 'H-10',
    ancient: 'W',
    positional: 'W',
  },
  {
    case: 'A transfer who lost both halves',
    example: 'H-16',
    ancient: 'L',
    positional: 'L',
  },
  {
    case: 'A transfer: the 1st half lost, the 2nd a draw',
    example: 'H-11',
    ancient: 'L',
    positional: 'L',
  },
  {
    case: 'A transfer: the 1st half won, the 2nd lost',
    example: '—',
    ancient: 'D',
    positional: 'D',
  },
  {
    case: 'A transfer whose halves are not entered',
    example: 'H-17',
    ancient: 'not published',
    positional: 'not published',
  },
];

/** What half-time and injuries change, by system. */
export const DETAIL_HALVES: {
  case: string;
  ancient: string;
  positional: string;
}[] = [
  {
    case: 'Changed the team (a transfer)',
    ancient:
      'Points: only goals and assists. Plus-minus and balance: the sum of the halves, each for the team of that half.',
    positional:
      'The bonus, plus-minus and balance by halves: the role, the team and the score of each half.',
  },
  {
    case: 'Changed the position',
    ancient: 'Changes nothing.',
    positional:
      'The result of the whole game; each half gives half of the bonus of its role.',
  },
  {
    case: 'Injured in the 2nd half or at half-time',
    ancient: 'Changes nothing.',
    positional: 'Only the 1st half counts, by the score of that half.',
  },
  {
    case: 'Injured in the 1st half',
    ancient: 'Changes nothing.',
    positional:
      'No bonus, plus-minus or balance. Goals and assists before the injury count.',
  },
  {
    case: 'Did not come',
    ancient: 'Nothing.',
    positional: 'Nothing, not even for a draw.',
  },
];

/** The answers of the owner for each system (docs/specs/halves.md, «Решения по системам»). */
export const DETAIL_DECISIONS: {
  id: string;
  system: DetailSystem;
  question: string;
  decision: string;
}[] = [
  {
    id: 'QA-01',
    system: 'Ancient',
    question: 'Plus-minus of a transfer',
    decision:
      'The sum of the halves, each for the team of that half: 2:3 for A, then 4:3 against B is −1 − 1 = −2.',
  },
  {
    id: 'QA-02',
    system: 'Ancient',
    question: 'A win, a draw, a loss',
    decision: 'No bonus: points are only goals and assists.',
  },
  {
    id: 'QA-03',
    system: 'Ancient',
    question: 'Changed the team at half-time',
    decision: 'This is a transfer, not a “dual” player.',
  },
  {
    id: 'QP-01',
    system: 'Positional',
    question: 'Plus-minus of a transfer',
    decision:
      'As in Ancient: by halves and not by the game. The bonus is by halves too.',
  },
  {
    id: 'QP-03',
    system: 'Positional',
    question: 'The order of the goals from S26/27',
    decision: 'Required: a game without it is not published (P-09, S10.114).',
  },
  {
    id: 'QP-02',
    system: 'Both systems',
    question: 'The outcome of a game: W, D, L or Injured',
    decision:
      'Each system has its own. Ancient: the game of the team. Positional: the finished halves; “Injured” when there are none. For a transfer both take the sign of the balance of the halves.',
  },
  {
    id: '—',
    system: 'Both systems',
    question: 'A transfer before S26/27',
    decision:
      'There have always been halves, so the rule is the same. A game with a transfer is published only when its halves are entered (S10.118).',
  },
  {
    id: '—',
    system: 'Both systems',
    question: 'Can a captain be a transfer?',
    decision: 'No: such a game is not saved, in any season (S10.117).',
  },
];

/** Table «Как считается сейчас в коде» of docs/specs/halves.md (M-01…M-11). */
export const DETAIL_ISSUES: {
  id: string;
  kind: RuleMarkKind;
  system: DetailSystem;
  metric: string;
  now: string;
  why: string;
}[] = [
  {
    id: 'M-03',
    kind: 'warning',
    system: 'Positional',
    metric: 'The bonus without a position',
    now: 'A row without a role gets a bonus of 0 and says nothing.',
    why: 'From S26/27 a game without roles is not published; before it there is no Positional (S10.127).',
  },
  {
    id: 'M-01',
    kind: 'note',
    system: 'Both systems',
    metric: 'An assist to a header',
    now: '+2 only when the order of the goals is entered, +1 without it.',
    why: 'Old games without the order give such assists 1 point too few.',
  },
  {
    id: 'M-02',
    kind: 'note',
    system: 'Positional',
    metric: 'A draw',
    now: '+0.25 for each half played (S10.107).',
    why: 'Past seasons have no Positional: their draws count only in Ancient.',
  },
  {
    id: 'M-04',
    kind: 'note',
    system: 'Both systems',
    metric: 'Plus-minus and balance of a transfer',
    now: 'The sum of the halves, each for the team of that half, in every season (S10.114). Halves not entered: 0.',
    why: 'In old games that are already published a transfer has 0 instead of the number of the first draft.',
  },
  {
    id: 'M-05',
    kind: 'note',
    system: 'Both systems',
    metric: 'Plus-minus and balance in two systems',
    now: 'Each system keeps its own numbers of a game (S10.110).',
    why: 'From S26/27 Positional counts them by halves.',
  },
  {
    id: 'M-06',
    kind: 'note',
    system: 'Both systems',
    metric: 'Plus-minus and the time on the pitch',
    now: 'Ancient takes the whole game, Positional only the finished halves (S10.104).',
    why: 'In Ancient an injured player still gets the goals scored after leaving: decided so.',
  },
  {
    id: 'M-07',
    kind: 'note',
    system: 'Both systems',
    metric: 'Balance (once LR)',
    now: '+1, 0 or −1 by the result of the team; ±0.5 for a half of a transfer and, in Positional, of an injured player.',
    why: 'The old name, last result, was misleading: it is a sum.',
  },
  {
    id: 'M-08',
    kind: 'note',
    system: 'Both systems',
    metric: 'The outcome of a transfer',
    now: 'The sign of the balance of the halves: more halves won is W, equal is D, fewer is L (S10.116).',
    why: 'Halves not entered in an old game: the outcome is unknown, the game is not in W, D or L.',
  },
  {
    id: 'M-09',
    kind: 'note',
    system: 'Both systems',
    metric: 'The first and the winning goal',
    now: 'Counted, but give no points.',
    why: 'Points for them wait for a separate decision (S10.97).',
  },
  {
    id: 'M-10',
    kind: 'note',
    system: 'Both systems',
    metric: 'Outcomes of the season, form, streaks, record of a captain',
    now: 'Each system has its own, and the switch changes them too (S10.116).',
    why: 'Injured in the 1st half of a lost game: L in Ancient, “Injured” in Positional. The game counts as played in both.',
  },
  {
    id: 'M-11',
    kind: 'note',
    system: 'Positional',
    metric: 'A game of S26/27 without the order of the goals',
    now: 'Not published (P-09, S10.114). In a draft a half without a score gives 0 and is not guessed.',
    why: 'The order and the half-time line give the score of each half.',
  },
];

export interface DetailExample {
  id: string;
  what: string;
  ancient: number[];
  /** Null before S26/27: there is no Positional. */
  positional: number[] | null;
}

/** Every example of docs/specs/halves.md: points, plus-minus and balance by the domain. */
export function detailExamples(): DetailExample[] {
  return Object.entries(EXAMPLES).map(([id, example]) => {
    const { ancient, positional } = playerPointsBreakdown(gameOf(example), 'p');
    const numbers = (s: typeof ancient) => [
      s.totalPoints,
      s.plusMinus,
      s.lastResult,
    ];
    return {
      id,
      what: example.what,
      ancient: numbers(ancient),
      positional:
        (example.season ?? HALVES_SINCE_SEASON) >= HALVES_SINCE_SEASON
          ? numbers(positional)
          : null,
    };
  });
}
