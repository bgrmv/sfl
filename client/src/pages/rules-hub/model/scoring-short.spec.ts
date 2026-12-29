import type { IGameDTO } from '@entities/game';
import { ROLE_BONUS, playerPointsBreakdown } from '@sfl/domain';
import { EXAMPLES, gameOf } from '@sfl/domain/halves-examples';
import { describe, expect, it } from 'vitest';
import {
  fiveNumbers,
  pickExample,
  points,
  shortAnswers,
  workedExample,
  type ExamplePerson,
} from './scoring-short';

const row = (playerId: string, teamId: string, over = {}) => ({
  playerId,
  teamId,
  goalsByFoot: 0,
  goalsByHead: 0,
  goalsByPenalty: 0,
  goalsByOwn: 0,
  assists: 0,
  isCaptain: false,
  isMVP: false,
  isDual: false,
  position: 'DEF',
  halves: [{ position: 'DEF' }, { position: 'DEF' }],
  ...over,
});

const goal = (
  kind: string,
  teamId: string,
  authorId: string,
  assists = [],
) => ({
  kind,
  teamId,
  authorId,
  assistIds: assists,
});

const game = (over = {}) =>
  ({
    id: 'g9',
    number: 9,
    season: 2027,
    status: 'published',
    teams: [
      { id: 'T1', color: 'YELLOW' },
      { id: 'T2', color: 'RED' },
    ],
    halfTimeAfter: 1,
    events: [
      goal('goal', 'T2', 'kris'),
      goal('goal', 'T2', 'kris'),
      goal('goal', 'T2', 'b', ['kris'] as never),
      goal('goal', 'T1', 'a'),
    ],
    statistics: [
      row('a', 'T1', { goalsByFoot: 1 }),
      row('b', 'T2', { goalsByFoot: 1 }),
      row('kris', 'T2', { goalsByFoot: 2, assists: 1 }),
    ],
    ...over,
  }) as unknown as IGameDTO;

const PEOPLE = new Map<string, ExamplePerson>(
  ['a', 'b', 'kris'].map(id => [id, { name: id.toUpperCase(), number: 38 }]),
);

const sum = (terms: { value: number }[]) =>
  terms.reduce((total, t) => total + t.value, 0);

describe('the five numbers (S10.196, GLOSSARY: Очки игрока)', () => {
  it('are the points of the domain in each system', () => {
    const values = (system: 'Ancient' | 'Positional') =>
      Object.fromEntries(fiveNumbers(system).map(n => [n.id, n.value]));
    const same = { foot: 1, head: 2, assist: 1, 'assist-head': 2 };
    expect(values('Ancient')).toEqual({ ...same, own: 0 });
    expect(values('Positional')).toEqual({ ...same, own: -1 });
  });

  it('a penalty and an own goal after a header are double (S10.222)', () => {
    const note = (system: 'Ancient' | 'Positional', id: string) =>
      fiveNumbers(system).find(n => n.id === id)!.note;
    expect(note('Positional', 'foot')).toContain('after a header it is +2');
    expect(note('Positional', 'own')).toContain('After a header −2');
    expect(note('Ancient', 'own')).toBe('−1 in Positional');
  });

  it('writes points with a real minus and an English decimal point', () => {
    expect([1, -1, 0, 0.5, -0.75].map(points)).toEqual([
      '+1',
      '−1',
      '0',
      '+0.5',
      '−0.75',
    ]);
  });
});

describe('the short answers', () => {
  const answer = (system: 'Ancient' | 'Positional', id: string) =>
    shortAnswers(system).find(a => a.id === id)!.text;

  it('a result gives nothing in Ancient and the bonus of the role in Positional', () => {
    expect(answer('Ancient', 'outcomes')).toContain('no points');
    for (const bonus of Object.values(ROLE_BONUS))
      expect(answer('Positional', 'outcomes')).toContain(`±${bonus}`);
    expect(answer('Positional', 'outcomes')).toContain('+0.5');
  });

  it('are three in both systems', () => {
    for (const system of ['Ancient', 'Positional'] as const)
      expect(shortAnswers(system).map(a => a.id)).toEqual([
        'outcomes',
        'halves',
        'mvp',
      ]);
  });
});

describe('the example from a real game', () => {
  it('takes a player with goals and an assist, the terms make the total', () => {
    const example = pickExample([game()], PEOPLE, 'Ancient')!;
    expect(example).toMatchObject({
      name: 'KRIS',
      shirt: { number: 38, color: 'var(--sfl-team-red)' },
      game: { season: 2027, number: 9 },
      total: 3,
    });
    expect(example.terms).toEqual([
      { label: '2 goals by foot', value: 2 },
      { label: '1 assist', value: 1 },
    ]);
  });

  it('adds the bonus of the role in Positional', () => {
    const example = pickExample([game()], PEOPLE, 'Positional')!;
    expect(example.terms.at(-1)).toEqual({
      label: 'a win as a defender',
      value: 3,
    });
    expect(example.total).toBe(6);
    expect(sum(example.terms)).toBe(6);
  });

  it('counts an assist to a header twice, apart from the others', () => {
    const headed = game({
      events: [
        goal('head', 'T2', 'b', ['kris'] as never),
        goal('goal', 'T2', 'kris'),
      ],
      statistics: [
        row('b', 'T2', { goalsByHead: 1 }),
        row('kris', 'T2', { goalsByFoot: 1, assists: 1 }),
      ],
    });
    expect(pickExample([headed], PEOPLE, 'Ancient')!.terms).toEqual([
      { label: '1 goal by foot', value: 1 },
      { label: '1 assist to a header', value: 2 },
    ]);
  });

  it('prefers the newest game', () => {
    const older = game({ id: 'g8', number: 8 });
    expect(pickExample([game(), older], PEOPLE, 'Ancient')!.game!.number).toBe(
      9,
    );
  });

  it.each([
    ['a game that is not published', { status: 'draft' }],
    [
      'a transfer',
      {
        statistics: [
          row('kris', 'T2', { goalsByFoot: 2, isDual: true }),
          row('kris', 'T1', { assists: 1, isDual: true }),
        ],
      },
    ],
    [
      'an injured player',
      {
        statistics: [
          row('kris', 'T2', { goalsByFoot: 2, assists: 1, injuredInHalf: 2 }),
        ],
      },
    ],
    [
      'an own goal',
      {
        statistics: [
          row('kris', 'T2', { goalsByFoot: 2, assists: 1, goalsByOwn: 1 }),
        ],
      },
    ],
  ])('passes by %s', (_, over) => {
    expect(pickExample([game(over)], PEOPLE, 'Ancient')).toBeNull();
  });

  it('passes by a player it cannot name', () => {
    expect(pickExample([game()], new Map(), 'Ancient')).toBeNull();
  });

  it('has no Positional example before S26/27 and none without a role', () => {
    expect(
      pickExample([game({ season: 2026 })], PEOPLE, 'Positional'),
    ).toBeNull();
    const noRole = game({
      statistics: [
        row('kris', 'T2', {
          goalsByFoot: 2,
          assists: 1,
          position: null,
          halves: [null, null],
        }),
      ],
    });
    expect(pickExample([noRole], PEOPLE, 'Positional')).toBeNull();
  });

  it('falls back to the example of the spec, counted the same way', () => {
    for (const system of ['Ancient', 'Positional'] as const) {
      const example = workedExample(system);
      const counted = playerPointsBreakdown(gameOf(EXAMPLES['H-04']), 'p');
      expect(example.total).toBe(
        (system === 'Ancient' ? counted.ancient : counted.positional)
          .totalPoints,
      );
      expect(sum(example.terms)).toBe(example.total);
      expect(example.game).toBeNull();
    }
  });
});
