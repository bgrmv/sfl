import type { RankingRow } from '@entities/player';
import { describe, expect, it } from 'vitest';
import { bestOf, podium, sharingLast } from './stats-leaders';
import { activeFilters, defaults, withValues } from './stats-query';

const row = (id: string, patch: Partial<RankingRow> = {}) =>
  ({
    id,
    name: id,
    rank: 1,
    days: 5,
    goals: 0,
    assists: 0,
    pm: 0,
    mvp: 0,
    pts: 1,
    ...patch,
  }) as RankingRow;

describe('podium: the first three rows of the table (S10.189)', () => {
  it('keeps the shared place of equal points', () => {
    const rows = [
      row('a', { rank: 1 }),
      row('b', { rank: 1 }),
      row('c', { rank: 3 }),
      row('d', { rank: 4 }),
    ];
    expect(podium(rows).map(r => [r.id, r.rank])).toEqual([
      ['a', 1],
      ['b', 1],
      ['c', 3],
    ]);
  });

  it('names who shares its last place and did not fit', () => {
    const rows = ['a', 'b', 'c', 'd', 'e'].map((id, i) =>
      row(id, { rank: i < 4 ? 1 : 5 }),
    );
    expect(sharingLast(rows).map(r => r.name)).toEqual(['d']);
    expect(sharingLast(rows.slice(0, 2))).toEqual([]);
    expect(sharingLast([])).toEqual([]);
  });

  it('nobody has points yet: no leaders', () => {
    expect(podium([row('a', { pts: 0 }), row('b', { pts: 0 })])).toEqual([]);
  });
});

describe('bestOf: who is the best by one number (S10.189)', () => {
  it('names the best by goals, assists, plus-minus and MVP', () => {
    const rows = [
      row('a', { goals: 5, assists: 1, pm: -2, mvp: 0 }),
      row('b', { goals: 2, assists: 4, pm: 3, mvp: 2 }),
    ];
    expect(bestOf(rows).map(b => [b.key, b.row.id, b.value])).toEqual([
      ['goals', 'a', 5],
      ['assists', 'b', 4],
      ['pm', 'b', 3],
      ['mvp', 'b', 2],
    ]);
  });

  it('equal numbers: fewer games first, and says how many share it', () => {
    const [goals] = bestOf([
      row('a', { goals: 5, days: 6 }),
      row('b', { goals: 5, days: 4 }),
      row('c', { goals: 5, days: 6 }),
    ]);
    expect(goals.row.id).toBe('b');
    expect(goals.others).toBe(2);
  });

  it('nobody above zero: the number has no best', () => {
    expect(bestOf([row('a', { pm: -1 })])).toEqual([]);
  });
});

describe('activeFilters: what differs from the plain table (S10.189)', () => {
  const plain = defaults(new Date('2026-12-26'));

  it('the plain table has none', () => {
    expect(activeFilters(plain)).toEqual([]);
  });

  it('each says itself and how to take it off', () => {
    const q = {
      ...plain,
      from: { season: 2027, number: 2 },
      to: { season: 2027, number: 4 },
      system: 'Positional' as const,
      role: 'None',
      active: false,
      captains: true,
      drafts: true,
    };
    expect(activeFilters(q, true)).toEqual([
      { key: 'from', label: 'From game 2', off: { from: null } },
      { key: 'to', label: 'To game 4', off: { to: null } },
      { key: 'drafts', label: 'Drafts', off: { drafts: false } },
      { key: 'active', label: 'With inactive', off: { active: true } },
      { key: 'captains', label: 'Captains', off: { captains: false } },
      { key: 'role', label: 'No position', off: { role: null } },
    ]);
  });

  it('a filter that does not act is not shown: the role in Ancient, the drafts of a guest', () => {
    const q = { ...plain, role: 'DEF', drafts: true };
    expect(activeFilters(q)).toEqual([]);
  });

  it('per game leaves out players with few games and says so', () => {
    expect(activeFilters(withValues(plain, 'game'))).toEqual([
      { key: 'min', label: '5+ games', off: { min: 0 } },
    ]);
  });

  it('in the career a game carries its season', () => {
    const q = {
      ...plain,
      scope: 'career' as const,
      from: { season: 2026, number: 3 },
    };
    expect(activeFilters(q)[0].label).toBe('From S25/26 game 3');
  });
});
