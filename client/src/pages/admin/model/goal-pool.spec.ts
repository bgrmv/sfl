import type { GameEvent } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { freeAssists, goalsToPlace, orderComplete } from './goal-pool';

const row = (
  playerId: string,
  teamId: string,
  over: Partial<Record<string, number>> = {},
) => ({
  playerId,
  teamId,
  goalsByFoot: 0,
  goalsByHead: 0,
  goalsByPenalty: 0,
  goalsByOwn: 0,
  assists: 0,
  ...over,
});
const ev = (
  n: number,
  kind: GameEvent['kind'],
  teamId: string,
  authorId: string,
  assistIds: string[] = [],
): GameEvent => ({ n, kind, teamId, authorId, assistIds });
const TEAMS: [string, string] = ['t1', 't2'];

describe('goal pool of the order (S10.27: the order places the totals)', () => {
  it('lists every goal of the totals by author and kind; an own goal counts for the rivals', () => {
    const rows = [
      row('a', 't1', { goalsByFoot: 2, goalsByHead: 1 }),
      row('b', 't2', { goalsByOwn: 1, goalsByPenalty: 1 }),
    ];
    expect(goalsToPlace(rows, [], TEAMS)).toEqual([
      { authorId: 'a', kind: 'goal', teamId: 't1', left: 2 },
      { authorId: 'a', kind: 'head', teamId: 't1', left: 1 },
      { authorId: 'b', kind: 'penalty', teamId: 't2', left: 1 },
      { authorId: 'b', kind: 'own', teamId: 't1', left: 1 },
    ]);
  });

  it('a placed goal leaves the pool; a kind with nothing left is not listed', () => {
    const rows = [row('a', 't1', { goalsByFoot: 2, goalsByHead: 1 })];
    const pool = goalsToPlace(
      rows,
      [ev(1, 'goal', 't1', 'a'), ev(2, 'head', 't1', 'a')],
      TEAMS,
    );
    expect(pool).toEqual([
      { authorId: 'a', kind: 'goal', teamId: 't1', left: 1 },
    ]);
  });

  it('a player of both teams (dual) has the goals of each team apart', () => {
    const rows = [
      row('x', 't1', { goalsByFoot: 1 }),
      row('x', 't2', { goalsByFoot: 1 }),
    ];
    const pool = goalsToPlace(rows, [ev(1, 'goal', 't2', 'x')], TEAMS);
    expect(pool).toEqual([
      { authorId: 'x', kind: 'goal', teamId: 't1', left: 1 },
    ]);
  });

  it('free assists are the assists of the totals not yet given in the order; the people of an own goal do not assist', () => {
    const rows = [
      row('a', 't1', { goalsByFoot: 2 }),
      row('b', 't1', { assists: 2 }),
      row('c', 't1', { assists: 1 }),
      row('d', 't2', { goalsByOwn: 1 }),
    ];
    const free = freeAssists(rows, [
      ev(1, 'goal', 't1', 'a', ['b']),
      ev(2, 'own', 't1', 'd', ['c']),
    ]);
    expect(free.get('t1|b')).toBe(1);
    expect(free.get('t1|c')).toBe(1);
    expect(free.get('t1|a')).toBe(0);
  });

  it('with a known attack the last touch and the passers of an own goal take their assists (S10.222)', () => {
    const rows = [
      row('b', 't1', { assists: 1 }),
      row('c', 't1', { assists: 1 }),
      row('d', 't2', { goalsByOwn: 1 }),
    ];
    const own = ev(1, 'own', 't1', 'd', ['c']);
    expect(orderComplete(rows, [own], TEAMS)).toBe(false);
    expect(
      orderComplete(rows, [{ ...own, attack: 'foot', attackerId: 'b' }], TEAMS),
    ).toBe(true);
  });

  it('the order is complete when every goal and assist is placed, or when there is no order', () => {
    const rows = [
      row('a', 't1', { goalsByFoot: 1 }),
      row('b', 't1', { assists: 1 }),
    ];
    expect(orderComplete(rows, [], TEAMS)).toBe(true);
    expect(orderComplete(rows, [ev(1, 'goal', 't1', 'a')], TEAMS)).toBe(false);
    expect(orderComplete(rows, [ev(1, 'goal', 't1', 'a', ['b'])], TEAMS)).toBe(
      true,
    );
  });
});
