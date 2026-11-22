import { describe, expect, it } from 'vitest';
import { orderChecks, summarySides } from './wizard-summary';

const teams = [
  { id: 't1', name: 'BMW' },
  { id: 't2', name: 'HONDA' },
];
const row = (
  playerId: string,
  teamId: string,
  over: Partial<Record<string, number>> = {},
) => ({
  playerId,
  teamId,
  goalsByLeg: 0,
  goalsByHead: 0,
  goalsByPenalty: 0,
  goalsByAuto: 0,
  passes: 0,
  ...over,
});

describe('summarySides: the numbers of the bar on top of the wizard', () => {
  it('counts players, goals, headers and passes of each team; a header weighs 2, an own goal counts for the rivals (GLOSSARY: score)', () => {
    const rows = [
      row('a', 't1', { goalsByLeg: 2, goalsByHead: 1, passes: 2 }),
      row('b', 't1', { goalsByPenalty: 1 }),
      row('c', 't2', { goalsByAuto: 1, passes: 1 }),
    ];
    expect(summarySides(teams, rows)).toEqual({
      sides: [
        { id: 't1', name: 'BMW', players: 2, goals: 6, heads: 1, passes: 2 },
        { id: 't2', name: 'HONDA', players: 1, goals: 0, heads: 0, passes: 1 },
      ],
      score: [6, 0],
    });
  });

  it('a game without squads is 0 : 0', () => {
    expect(summarySides(teams, []).score).toEqual([0, 0]);
  });
});

describe('orderChecks: what the goal order has to prove', () => {
  const ok = (checks: ReturnType<typeof orderChecks>) =>
    Object.fromEntries(checks.map(c => [c.key, c.ok]));

  it('every kind is ok when the order matches the totals', () => {
    const checks = orderChecks({
      totals: { goal: 2, head: 1, penalty: 0, own: 0, pass: 2 },
      order: { goal: 2, head: 1, penalty: 0, own: 0, pass: 2 },
      violations: [],
    });
    expect(ok(checks)).toEqual({
      goal: true,
      head: true,
      penalty: true,
      own: true,
      pass: true,
      people: true,
    });
    expect(checks.find(c => c.key === 'goal')?.text).toBe(
      'All 2 goals are in the order',
    );
  });

  it('a kind with fewer goals in the order is not distributed', () => {
    const checks = orderChecks({
      totals: { goal: 3, head: 0, penalty: 1, own: 0, pass: 2 },
      order: { goal: 2, head: 0, penalty: 1, own: 0, pass: 1 },
      violations: [],
    });
    expect(ok(checks)).toMatchObject({
      goal: false,
      pass: false,
      penalty: true,
    });
    expect(checks.find(c => c.key === 'goal')?.text).toBe(
      '2 of 3 goals are in the order',
    );
  });

  it('a scorer or a passer of the wrong team breaks the check of the people', () => {
    const checks = orderChecks({
      totals: { goal: 1, head: 0, penalty: 0, own: 0, pass: 1 },
      order: { goal: 1, head: 0, penalty: 0, own: 0, pass: 1 },
      violations: [
        {
          path: 'events.0.assistIds.0',
          message: 'The passer plays for the team of the goal',
        },
      ],
    });
    expect(ok(checks)['people']).toBe(false);
    expect(checks.find(c => c.key === 'people')?.text).toContain('passer');
  });
});
