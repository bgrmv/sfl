import {
  EnumPlayerPosition,
  POSITIONAL_DRAW_POINTS,
  ROLE_BONUS,
} from '@sfl/domain';
import { describe, expect, it } from 'vitest';
import { formatPoints, pointsInGame, systemsTable } from './systems-table';

const row = (id: string) => {
  const found = systemsTable().find(r => r.id === id);
  if (!found) throw new Error(`no row ${id}`);
  return [found.ancient, found.positional, found.same];
};

describe('table of the two systems (S10.70)', () => {
  it('actions: the same in both, but an own goal costs a point in the new one only', () => {
    expect(row('goal-foot')).toEqual(['+1', '+1', true]);
    expect(row('goal-head')).toEqual(['+2', '+2', true]);
    expect(row('goal-penalty')).toEqual(['+1', '+1', true]);
    expect(row('assist')).toEqual(['+1', '+1', true]);
    expect(row('assist-head')).toEqual(['+2', '+2', true]);
    expect(row('own-goal')).toEqual(['0', '−1', false]);
    // After a header both are double (S10.222)
    expect(row('goal-penalty-head')).toEqual(['+2', '+2', true]);
    expect(row('own-goal-head')).toEqual(['0', '−2', false]);
  });

  it('the result: nothing in the ancient system, the bonus of the role in the positional', () => {
    expect(row('result-GK')).toEqual(['0 / 0', '+4 / −4', false]);
    expect(row('result-DEF')).toEqual(['0 / 0', '+3 / −3', false]);
    expect(row('result-MID')).toEqual(['0 / 0', '+2 / −2', false]);
    expect(row('result-FWD')).toEqual(['0 / 0', '+1 / −1', false]);
    expect(row('draw')).toEqual(['0', '+0.5', false]);
  });

  it('agrees with the constants of the calculation, a draw is the same for every role', () => {
    for (const role of Object.values(EnumPlayerPosition)) {
      expect(pointsInGame(role, 'won').positional).toBe(ROLE_BONUS[role]);
      expect(pointsInGame(role, 'lost').positional).toBe(-ROLE_BONUS[role]);
      expect(pointsInGame(role, 'draw').positional).toBe(
        POSITIONAL_DRAW_POINTS,
      );
    }
  });

  it('a defender with one assist: 1 in the ancient system, 4 after a win and −2 after a loss', () => {
    const of = (result: 'won' | 'lost') =>
      pointsInGame(EnumPlayerPosition.Defender, result, { assists: 1 });
    expect(of('won')).toMatchObject({ ancient: 1, positional: 4 });
    expect(of('lost')).toMatchObject({ ancient: 1, positional: -2 });
  });

  it('the total is the points of the player and the bonus of the result (S10.223)', () => {
    const { own, bonus } = pointsInGame(EnumPlayerPosition.Forward, 'draw', {
      assists: 1,
    });
    expect(own).toEqual({ ancient: 1, positional: 1 });
    expect(bonus).toEqual({ ancient: 0, positional: 0.5 });
  });

  it('writes points with a sign and a real minus', () => {
    expect([1.5, -2, 0].map(formatPoints)).toEqual(['+1.5', '−2', '0']);
  });
});
