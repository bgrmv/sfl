// The course of a game and what stands out in a season (GLOSSARY: «Камбэк», «Рекорды сезона»).
// Everything comes from the order of the goals (S10.27) and the score, nobody marks it by hand.
import type { GameEvent } from './game-metadata.js';
import { goalWeight } from './goal-weight.js';

export interface GoalStep {
  /** The half of the goal when the half-time is known. */
  half: 1 | 2 | null;
  /** The score of both teams after the goal. */
  a: number;
  b: number;
  side: 0 | 1;
  weight: number;
}

/**
 * The course of the score (S10.27, S10.150): a goal weighs as `goalWeight` says, an
 * own goal counts for the team of the event.
 */
export function scoreTimeline(
  events: readonly GameEvent[],
  [aTeam]: readonly [string | undefined, string | undefined],
  halfTimeAfter: number | null,
): GoalStep[] {
  let a = 0;
  let b = 0;
  return events.map((event, index) => {
    const weight = goalWeight(event);
    const side = event.teamId === aTeam ? 0 : 1;
    if (side === 0) a += weight;
    else b += weight;
    const half = halfTimeAfter === null ? null : index < halfTimeAfter ? 1 : 2;
    return { half, a, b, side, weight };
  });
}

/** How far behind the winner was at the worst moment; 0 in a draw and when it was never behind. */
export function comebackFrom(
  steps: readonly Pick<GoalStep, 'a' | 'b'>[],
): number {
  const last = steps.at(-1);
  if (!last || last.a === last.b) return 0;
  const sign = last.a > last.b ? 1 : -1;
  return Math.max(0, ...steps.map(s => (s.b - s.a) * sign));
}

/**
 * The score of the comeback, the winner first ("from 0:2"): the worst one he turned, the later of
 * two equal gaps. Null
 * in a draw and when the winner was never behind.
 */
export function worstScore(
  steps: readonly Pick<GoalStep, 'a' | 'b'>[],
): [number, number] | null {
  const gap = comebackFrom(steps);
  const last = steps.at(-1);
  if (!gap || !last) return null;
  const sign = last.a > last.b ? 1 : -1;
  const worst = steps.filter(s => (s.b - s.a) * sign === gap).at(-1);
  if (!worst) return null;
  return sign > 0 ? [worst.a, worst.b] : [worst.b, worst.a];
}

/** How many times the lead went from one team to the other; a draw takes it from nobody. */
export function leadChanges(
  steps: readonly Pick<GoalStep, 'a' | 'b'>[],
): number {
  const leaders = steps
    .filter(s => s.a !== s.b)
    .map(s => (s.a > s.b ? 'a' : 'b'));
  return leaders.filter((team, i) => i > 0 && team !== leaders[i - 1]).length;
}

export interface GoalRun {
  side: 0 | 1;
  goals: number;
}

/** The longest run of goals of one team without an answer, the first of equal ones. */
export function longestRun(
  steps: readonly Pick<GoalStep, 'side'>[],
): GoalRun | null {
  let best: GoalRun | null = null;
  let goals = 0;
  steps.forEach(({ side }, i) => {
    goals = steps[i - 1]?.side === side ? goals + 1 : 1;
    if (goals > (best?.goals ?? 0)) best = { side, goals };
  });
  return best;
}

export interface RecordGame {
  score: readonly [number, number];
  /** 0 when the order of the goals is not known. */
  comeback: number;
}

/**
 * The records of a season: the biggest win, the best comeback and the highest score. The one who
 * was first keeps a record that is only repeated, so the games go oldest first.
 */
export function seasonRecords<T extends RecordGame>(
  games: readonly T[],
): { biggestWin: T | null; comeback: T | null; highestScore: T | null } {
  const best = (value: (game: T) => number): T | null => {
    let top: T | null = null;
    for (const game of games)
      if (value(game) > (top ? value(top) : 0)) top = game;
    return top;
  };
  return {
    biggestWin: best(g => Math.abs(g.score[0] - g.score[1])),
    comeback: best(g => g.comeback),
    highestScore: best(g => g.score[0] + g.score[1]),
  };
}

export interface MvpTally {
  playerId: string;
  /** How many times MVP, with a medal or without. */
  total: number;
  /** Gold, silver, bronze. */
  medals: [number, number, number];
}

/** Who was MVP in a season: by gold, then silver, bronze and the number of times. */
export function mvpTally(
  mvps: readonly { playerId: string; place?: number | null }[],
): MvpTally[] {
  const rows = new Map<string, MvpTally>();
  for (const { playerId, place } of mvps) {
    const row = rows.get(playerId) ?? { playerId, total: 0, medals: [0, 0, 0] };
    row.total++;
    if (place === 1 || place === 2 || place === 3) row.medals[place - 1]++;
    rows.set(playerId, row);
  }
  return [...rows.values()].sort(
    (x, y) =>
      y.medals[0] - x.medals[0] ||
      y.medals[1] - x.medals[1] ||
      y.medals[2] - x.medals[2] ||
      y.total - x.total,
  );
}
