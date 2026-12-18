// The first goal and the winning goal of a game come from the order of the goals
// (GLOSSARY: «Первый гол», «Победный гол»; decision of the owner 2026-12-18, S10.97).
import { describe, expect, it } from 'vitest';

import type { GameEvent } from './game-metadata.js';
import { goalMoments } from './goal-moments.js';

const T = ['A', 'B'] as const;
const goal = (teamId: string, kind: GameEvent['kind'] = 'goal'): GameEvent => ({
  kind,
  teamId,
  authorId: `p-${teamId}`,
  assistIds: [],
});

describe('goalMoments', () => {
  it('a game without goals has neither', () => {
    expect(goalMoments([], T)).toEqual({ first: null, winning: null });
  });

  it('the first goal is the first of the order', () => {
    expect(goalMoments([goal('B'), goal('A'), goal('B')], T).first).toBe(0);
  });

  it('a draw has a first goal but no winning goal', () => {
    expect(goalMoments([goal('A'), goal('B')], T)).toEqual({
      first: 0,
      winning: null,
    });
  });

  it('the winning goal takes the winner one past the final score of the loser', () => {
    // A 3 : 2 B: A leads 1:0, B turns it 1:2, A scores 2:2 and 3:2. The last goal wins.
    const events = [goal('A'), goal('B'), goal('B'), goal('A'), goal('A')];
    expect(goalMoments(events, T)).toEqual({ first: 0, winning: 4 });
  });

  it('a lead that is never lost: the goal past the final score of the loser', () => {
    // A 4 : 1 B: the second goal of A already beats the one goal of B.
    const events = [goal('A'), goal('A'), goal('B'), goal('A'), goal('A')];
    expect(goalMoments(events, T).winning).toBe(1);
  });

  it('a goal by head weighs 2 and can be the winning one at once', () => {
    // A 2 : 1 B: B leads 0:1, the head goal of A makes it 2:1.
    expect(goalMoments([goal('B'), goal('A', 'head')], T).winning).toBe(1);
  });

  it('an own goal counts for the team in its teamId', () => {
    // The own goal of a B player counts for A (teamId 'A'): A 2 : 1 B
    const events = [goal('A', 'own'), goal('B'), goal('A')];
    expect(goalMoments(events, T)).toEqual({ first: 0, winning: 2 });
  });

  it('a goal of a team not in the game is ignored', () => {
    expect(goalMoments([goal('X'), goal('A')], T)).toEqual({
      first: 1,
      winning: 1,
    });
  });
});
