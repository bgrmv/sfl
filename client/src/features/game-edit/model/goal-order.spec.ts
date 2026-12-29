import { describe, expect, it } from 'vitest';
import type { GameEvent } from '@sfl/schemas';
import { renumber, scoreAfter } from './goal-order';

const ev = (
  n: number,
  kind: GameEvent['kind'],
  teamId: string,
  authorId: string,
  assistIds: string[] = [],
): GameEvent => ({ n, kind, teamId, authorId, assistIds });

describe('goal order of the match wizard (S10.67)', () => {
  it('the score after every goal: a header weighs 2, an own goal counts for the team of the event (GLOSSARY: score)', () => {
    const score = scoreAfter(
      [
        ev(1, 'goal', 'w', 'a'),
        ev(2, 'own', 'r', 'a'),
        ev(3, 'head', 'w', 'b'),
        { ...ev(4, 'penalty', 'r', 'c'), attack: 'head' },
        { ...ev(5, 'own', 'w', 'c'), attack: 'foot' },
      ],
      ['w', 'r'],
    );

    expect(score).toEqual([
      [1, 0],
      [1, 1],
      [3, 1],
      [3, 3],
      [4, 3],
    ]);
  });

  it('renumbers the goals from 1 after one is removed or moved', () => {
    const out = renumber([ev(3, 'goal', 'w', 'a'), ev(7, 'goal', 'r', 'c')]);

    expect(out.map(e => e.n)).toEqual([1, 2]);
  });
});
