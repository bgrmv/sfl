import { goalWeight } from '@sfl/domain';
import type { GameEvent } from '@sfl/schemas';

// The order of the goals of a game (S10.27, S10.67): it places the totals of the
// players in time; the totals themselves are typed on the statistics step.

/** The goals are numbered 1, 2, 3 in the order given. */
export const renumber = (events: readonly GameEvent[]): GameEvent[] =>
  events.map((event, i) => ({ ...event, n: i + 1 }));

/**
 * The score `[first, second]` after every goal; the goal counts for `event.teamId`,
 * a goal after a header weighs 2 (GLOSSARY: score).
 */
export function scoreAfter(
  events: readonly GameEvent[],
  teamIds: readonly [string, string],
): [number, number][] {
  const score: [number, number] = [0, 0];
  return events.map(event => {
    const side = teamIds.indexOf(event.teamId);
    if (side >= 0) score[side] += goalWeight(event);
    return [score[0], score[1]];
  });
}
