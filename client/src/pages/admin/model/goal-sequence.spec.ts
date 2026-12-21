import { describe, expect, it } from 'vitest';
import {
  defaultHalfTime,
  halfTimeAfterRemoval,
  moveInSequence,
  sequenceOf,
} from './goal-sequence';

describe('the goal order with the half-time as one list', () => {
  it('lists the goals with the half-time in its place', () => {
    expect(sequenceOf(3, 1)).toEqual([
      { kind: 'goal', goal: 0 },
      { kind: 'half' },
      { kind: 'goal', goal: 1 },
      { kind: 'goal', goal: 2 },
    ]);
    expect(sequenceOf(2, 2).at(-1)).toEqual({ kind: 'half' });
    expect(sequenceOf(2, null)).toEqual([
      { kind: 'goal', goal: 0 },
      { kind: 'goal', goal: 1 },
    ]);
  });

  it('a goal dragged over the half-time moves it by one goal', () => {
    // [g0, HT, g1, g2]: g2 to the top
    expect(moveInSequence(3, 1, 3, 0)).toEqual({
      order: [2, 0, 1],
      halfTimeAfter: 2,
    });
    // g0 below the half-time
    expect(moveInSequence(3, 1, 0, 1)).toEqual({
      order: [0, 1, 2],
      halfTimeAfter: 0,
    });
  });

  it('the half-time is dragged like a goal', () => {
    expect(moveInSequence(3, 1, 1, 3)).toEqual({
      order: [0, 1, 2],
      halfTimeAfter: 3,
    });
    expect(moveInSequence(3, 3, 3, 0)).toEqual({
      order: [0, 1, 2],
      halfTimeAfter: 0,
    });
  });

  it('goals swap among themselves and the half-time stays', () => {
    expect(moveInSequence(3, 3, 2, 0)).toEqual({
      order: [2, 0, 1],
      halfTimeAfter: 3,
    });
    expect(moveInSequence(2, null, 0, 1)).toEqual({
      order: [1, 0],
      halfTimeAfter: null,
    });
  });

  it('a move out of the list changes nothing', () => {
    expect(moveInSequence(2, 1, 0, 5)).toEqual({
      order: [0, 1],
      halfTimeAfter: 1,
    });
  });

  it('the default half-time stands in the middle of the goals placed', () => {
    expect(defaultHalfTime(0)).toBe(0);
    expect(defaultHalfTime(1)).toBe(1);
    expect(defaultHalfTime(4)).toBe(2);
    expect(defaultHalfTime(5)).toBe(3);
  });

  it('a goal taken out before the half-time pulls it up by one', () => {
    expect(halfTimeAfterRemoval(2, 0)).toBe(1);
    expect(halfTimeAfterRemoval(2, 1)).toBe(1);
    expect(halfTimeAfterRemoval(2, 2)).toBe(2);
    expect(halfTimeAfterRemoval(null, 0)).toBeNull();
  });
});
