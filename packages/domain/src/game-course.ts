// The course of a game and what stands out in a season (GLOSSARY: «Камбэк», «Рекорды сезона»).
// Everything comes from the order of the goals (S10.27) and the score, nobody marks it by hand.
import type { GameEvent } from './game-metadata.js';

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
 * The course of the score (S10.27, S10.150): a header weighs 2, an own goal counts for the team
 * of the event.
 */
export function scoreTimeline(
  events: readonly GameEvent[],
  [aTeam]: readonly [string | undefined, string | undefined],
  halfTimeAfter: number | null,
): GoalStep[] {
  let a = 0;
  let b = 0;
  return events.map((event, index) => {
    const weight = event.kind === 'head' ? 2 : 1;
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
