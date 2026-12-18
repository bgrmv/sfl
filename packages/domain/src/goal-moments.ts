// The first goal and the winning goal of a game (GLOSSARY: «Первый гол», «Победный гол»).
// Both come from the order of the goals (S10.27), nobody marks them by hand.
import type { GameEvent } from './game-metadata.js';

export interface GoalMoments {
  /** Index in the order of the first goal; null without goals. */
  first: number | null;
  /** Index of the goal that took the winner one past the final score of the loser; null in a draw. */
  winning: number | null;
}

/** A goal by head weighs 2 in the score, the others 1 (an own goal counts for `teamId`). */
const weight = (event: GameEvent) => (event.kind === 'head' ? 2 : 1);

export function goalMoments(
  events: readonly GameEvent[],
  teamIds: readonly [string, string] | readonly string[],
): GoalMoments {
  const side = (event: GameEvent) => teamIds.indexOf(String(event.teamId));
  const counted = events
    .map((event, index) => ({
      index,
      side: side(event),
      weight: weight(event),
    }))
    .filter(goal => goal.side === 0 || goal.side === 1);

  const final = [0, 0];
  for (const goal of counted) final[goal.side] += goal.weight;

  const first = counted[0]?.index ?? null;
  if (final[0] === final[1]) return { first, winning: null };

  const winner = final[0] > final[1] ? 0 : 1;
  const loserFinal = final[1 - winner];
  let running = 0;
  for (const goal of counted) {
    if (goal.side !== winner) continue;
    running += goal.weight;
    if (running > loserFinal) return { first, winning: goal.index };
  }
  return { first, winning: null };
}
