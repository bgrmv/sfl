import { describe, expect, it } from 'vitest';
import { scoringTable, signed, type ScoringSystem } from './scoring-table';

const row = (system: ScoringSystem, id: string) => {
  const found = scoringTable(system)
    .flatMap(g => g.rows)
    .find(r => r.id === id);
  if (!found) throw new Error(`no row ${id}`);
  return [found.win, found.draw, found.loss];
};

describe('scoring table (docs/specs/halves.md)', () => {
  it('writes points the Russian way, with a real minus', () => {
    expect([1.5, -0.75, 0, 2].map(signed)).toEqual([
      '+1,5',
      '−0,75',
      '0',
      '+2',
    ]);
  });

  it('positional: a whole game gives the bonus of the role, a draw +0.5 to all', () => {
    expect(row('Positional', 'pos-GK')).toEqual([4, 0.5, -4]);
    expect(row('Positional', 'pos-DEF')).toEqual([3, 0.5, -3]);
    expect(row('Positional', 'pos-MID')).toEqual([2, 0.5, -2]);
    expect(row('Positional', 'pos-FWD')).toEqual([1, 0.5, -1]);
  });

  it('positional: a half gives half of its role, the half of the injury nothing', () => {
    expect(row('Positional', 'half-GK')).toEqual([2, 0.25, -2]);
    expect(row('Positional', 'half-DEF')).toEqual([1.5, 0.25, -1.5]);
    expect(row('Positional', 'half-MID')).toEqual([1, 0.25, -1]);
    expect(row('Positional', 'half-FWD')).toEqual([0.5, 0.25, -0.5]);
    expect(row('Positional', 'injured-1')).toEqual([0, 0, 0]);
    expect(row('Positional', 'absent')).toEqual([null, null, null]);
  });

  it('positional: two roles are a formula with worked examples', () => {
    const groups = scoringTable('Positional');
    const rows = groups.flatMap(g => g.rows);
    const totals = (id: string) =>
      rows
        .find(r => r.id === id)
        ?.formula?.examples.map(e => [e.first.value, e.second.value, e.total]);
    expect(totals('change-position')).toEqual([
      [1.5, 0.5, 2],
      [0.25, 0.25, 0.5],
      [-1.5, -0.5, -2],
    ]);
    expect(totals('switched')).toEqual([
      [1.5, 1, 2.5],
      [1.5, -1, 0.5],
      [0.25, -1, -0.75],
    ]);
    expect(groups.map(g => g.id)).toEqual([
      'new',
      'half',
      'positions',
      'states',
      'switched',
      'actions',
    ]);
    expect(groups.find(g => g.id === 'switched')?.special).toBeTruthy();
  });

  it('ancient: the result gives no points, halves change nothing', () => {
    expect(row('Ancient', 'any-position')).toEqual([0, 0, 0]);
    expect(row('Ancient', 'one-half')).toEqual([0, 0, 0]);
    const groups = scoringTable('Ancient').map(g => g.id);
    expect(groups).toEqual(['result', 'actions']);
  });

  it('each system has its own actions, titled by the system', () => {
    const title = (system: ScoringSystem) =>
      scoringTable(system).find(g => g.id === 'actions')?.title;
    expect(title('Positional')).toBe('Действия игрока · POSITIONAL');
    expect(title('Ancient')).toBe('Действия игрока · ANCIENT');
  });

  it('the actions of a player weigh the same in both systems, whatever the result', () => {
    for (const system of ['Ancient', 'Positional'] as const) {
      expect(row(system, 'assist')).toEqual([1, 1, 1]);
      expect(row(system, 'assist-head')).toEqual([2, 2, 2]);
      expect(row(system, 'goal-foot')).toEqual([1, 1, 1]);
      expect(row(system, 'goal-head')).toEqual([2, 2, 2]);
      expect(row(system, 'first-goal')).toEqual([0, 0, 0]);
    }
  });

  it('a penalty, an own goal and an injury are new in S26/27: a NEW block of the positional system only (owner 2026-12-22)', () => {
    const fresh = scoringTable('Positional').find(g => g.id === 'new')!;
    expect(fresh.special).toBe('NEW');
    expect(fresh.rows.map(r => r.id)).toEqual([
      'own-goal',
      'own-goal-head',
      'goal-penalty',
      'goal-penalty-head',
      'injury',
    ]);
    expect(row('Positional', 'own-goal')).toEqual([-1, -1, -1]);
    expect(row('Positional', 'goal-penalty')).toEqual([1, 1, 1]);
    // After a header both weigh 2 (S10.222)
    expect(row('Positional', 'own-goal-head')).toEqual([-2, -2, -2]);
    expect(row('Positional', 'goal-penalty-head')).toEqual([2, 2, 2]);
    const ancient = scoringTable('Ancient').flatMap(g => g.rows.map(r => r.id));
    expect(ancient).not.toContain('own-goal');
    expect(ancient).not.toContain('goal-penalty');
    expect(ancient.filter(id => id.startsWith('injur'))).toEqual([]);
    const actions = scoringTable('Positional').find(g => g.id === 'actions')!;
    expect(actions.rows.map(r => r.id)).not.toContain('own-goal');
  });

  it('an injured player is counted by the score of the half he finished, not of the game (S10.115)', () => {
    const rows = scoringTable('Positional').flatMap(g => g.rows);
    for (const id of ['injured-2', 'injured-break']) {
      expect(rows.find(r => r.id === id)?.span).toContain('счёт этого тайма');
    }
  });

  it('marks what the code does not follow yet', () => {
    const positions = scoringTable('Positional').find(
      g => g.id === 'positions',
    );
    // M-02 is fixed (S10.107): the draw of the new system has no mark
    expect(positions?.mark).toBeUndefined();
    // M-04 is decided (owner 2026-12-21): a transfer by his halves, in ANCIENT too
    const switched = scoringTable('Ancient')
      .flatMap(g => g.rows)
      .find(r => r.id === 'switched');
    expect(switched?.mark).toBeUndefined();
    expect(switched?.plusMinus).toBe('сумма по таймам');
  });
});
