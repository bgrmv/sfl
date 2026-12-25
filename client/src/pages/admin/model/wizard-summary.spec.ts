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
  goalsByFoot: 0,
  goalsByHead: 0,
  goalsByPenalty: 0,
  goalsByOwn: 0,
  assists: 0,
  ...over,
});

describe('summarySides: the numbers of the bar on top of the wizard', () => {
  it('counts players, goals, headers and assists of each team; a header weighs 2, an own goal counts for the rivals (GLOSSARY: score)', () => {
    const rows = [
      row('a', 't1', { goalsByFoot: 2, goalsByHead: 1, assists: 2 }),
      row('b', 't1', { goalsByPenalty: 1 }),
      row('c', 't2', { goalsByOwn: 1, assists: 1 }),
    ];
    expect(summarySides(teams, rows)).toEqual({
      sides: [
        {
          id: 't1',
          name: 'BMW',
          color: 'var(--sfl-team-yellow)',
          players: 2,
          goals: 6,
          heads: 1,
          assists: 2,
        },
        {
          id: 't2',
          name: 'HONDA',
          color: 'var(--sfl-team-red)',
          players: 1,
          goals: 0,
          heads: 0,
          assists: 1,
        },
      ],
      score: [6, 0],
    });
  });

  it('a game without squads is 0 : 0', () => {
    expect(summarySides(teams, []).score).toEqual([0, 0]);
  });

  it('the colour of a side is the colour of its team, not of its place', () => {
    const [first, second] = summarySides(
      [
        { id: 't2', name: 'HONDA', color: 'RED' },
        { id: 't1', name: 'BMW', color: 'YELLOW' },
      ],
      [],
    ).sides;
    expect(first.color).toBe('var(--sfl-team-red)');
    expect(second.color).toBe('var(--sfl-team-yellow)');
  });
});

describe('orderChecks: what the goal order has to prove', () => {
  const ok = (checks: ReturnType<typeof orderChecks>) =>
    Object.fromEntries(checks.map(c => [c.key, c.ok]));

  it('every kind is ok when the order matches the totals', () => {
    const checks = orderChecks({
      totals: { goal: 2, head: 1, penalty: 0, own: 0, assist: 2 },
      order: { goal: 2, head: 1, penalty: 0, own: 0, assist: 2 },
      violations: [],
    });
    expect(ok(checks)).toEqual({
      goal: true,
      head: true,
      penalty: true,
      own: true,
      assist: true,
      people: true,
    });
    expect(checks.find(c => c.key === 'goal')?.text).toBe(
      'All 2 goals are in the order',
    );
  });

  it('one goal reads as one (S10.97)', () => {
    const one = { goal: 1, head: 0, penalty: 0, own: 1, assist: 0 };
    const texts = orderChecks({ totals: one, order: one, violations: [] }).map(
      c => c.text,
    );
    expect(texts).toContain('The only goal is in the order');
    expect(texts).toContain('The only own goal is in the order');
  });

  it('a kind with fewer goals in the order is not distributed', () => {
    const checks = orderChecks({
      totals: { goal: 3, head: 0, penalty: 1, own: 0, assist: 2 },
      order: { goal: 2, head: 0, penalty: 1, own: 0, assist: 1 },
      violations: [],
    });
    expect(ok(checks)).toMatchObject({
      goal: false,
      assist: false,
      penalty: true,
    });
    expect(checks.find(c => c.key === 'goal')?.text).toBe(
      '2 of 3 goals are in the order',
    );
  });

  it('a scorer or an assister of the wrong team breaks the check of the people', () => {
    const checks = orderChecks({
      totals: { goal: 1, head: 0, penalty: 0, own: 0, assist: 1 },
      order: { goal: 1, head: 0, penalty: 0, own: 0, assist: 1 },
      violations: [
        {
          path: 'events.0.assistIds.0',
          message: 'The assister plays for the team of the goal',
        },
      ],
    });
    expect(ok(checks)['people']).toBe(false);
    expect(checks.find(c => c.key === 'people')?.text).toContain('assister');
  });
});
