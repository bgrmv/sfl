import { describe, expect, it } from 'vitest';

import { placeShifts, type ShiftPlayer } from './place-shift.js';

const player = (
  id: string,
  games: Record<number, { points: number; goals?: number }>,
): ShiftPlayer => ({
  id,
  name: id,
  games: Object.fromEntries(
    Object.entries(games).map(([n, g]) => [n, { points: g.points, goals: g.goals ?? 0 }]),
  ),
});

describe('placeShifts (GLOSSARY: ranking, place shift since the previous game)', () => {
  it('a positive shift when the player rose after the last game', () => {
    const shifts = placeShifts([
      player('Anna', { 1: { points: 5 }, 2: { points: 0 } }),
      player('Boris', { 1: { points: 3 }, 2: { points: 1 } }),
      player('Clara', { 1: { points: 1 }, 2: { points: 6 } }),
    ]);
    // before game 2: Anna 5, Boris 3, Clara 1. After: Clara 7, Anna 5, Boris 4.
    expect(shifts.get('Clara')).toBe(2);
    expect(shifts.get('Anna')).toBe(-1);
    expect(shifts.get('Boris')).toBe(-1);
  });

  it('zero when the place did not change', () => {
    const shifts = placeShifts([
      player('Anna', { 1: { points: 5 }, 2: { points: 1 } }),
      player('Boris', { 1: { points: 1 }, 2: { points: 1 } }),
    ]);
    expect(shifts.get('Anna')).toBe(0);
    expect(shifts.get('Boris')).toBe(0);
  });

  it('no shift for a player who has no place before the last game', () => {
    const shifts = placeShifts([
      player('Anna', { 1: { points: 5 }, 2: { points: 1 } }),
      player('Newbie', { 2: { points: 9 } }),
    ]);
    expect(shifts.has('Newbie')).toBe(false);
    // Anna was first, the newcomer with 9 points took her place
    expect(shifts.get('Anna')).toBe(-1);
  });

  it('a player who skipped the last game keeps the shift caused by the others', () => {
    const shifts = placeShifts([
      player('Anna', { 1: { points: 5 } }),
      player('Boris', { 1: { points: 3 }, 2: { points: 4 } }),
    ]);
    expect(shifts.get('Boris')).toBe(1);
    expect(shifts.get('Anna')).toBe(-1);
  });

  it('equal points share a place, more goals do not move it (S10.177)', () => {
    const shifts = placeShifts([
      player('Anna', { 1: { points: 3, goals: 2 }, 2: { points: 0 } }),
      player('Boris', { 1: { points: 2, goals: 1 }, 2: { points: 1 } }),
      player('Clara', { 1: { points: 1 }, 2: { points: 0 } }),
    ]);
    // before: 1, 2, 3; after: Anna and Boris have 3 points, both are first
    expect(shifts.get('Anna')).toBe(0);
    expect(shifts.get('Boris')).toBe(1);
    expect(shifts.get('Clara')).toBe(0);
  });

  it('nothing to compare with one game or none', () => {
    expect(placeShifts([player('Anna', { 1: { points: 5 } })]).size).toBe(0);
    expect(placeShifts([]).size).toBe(0);
  });
});
