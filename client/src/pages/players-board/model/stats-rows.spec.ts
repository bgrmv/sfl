import type { RankingRow } from '@entities/player';
import { POSITION_DETAILS } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { parseQuery, type StatsQuery } from './stats-query';
import { placeTrends, statsRows } from './stats-rows';

const TODAY = new Date('2026-12-22T12:00:00Z');
const q = (over: Partial<StatsQuery> = {}): StatsQuery => ({
  ...parseQuery({ active: '0' }, TODAY),
  ...over,
});

const row = (over: Partial<RankingRow>): RankingRow => ({
  id: over.name ?? 'x',
  rank: 0,
  name: 'x',
  person: '',
  deceased: false,
  who: { name: '', nickname: '', surname: '' },
  ini: 'X',
  no: null,
  days: 10,
  goals: 0,
  foot: 0,
  head: 0,
  pen: 0,
  assists: 0,
  og: 0,
  pm: 0,
  lr: 0,
  mvp: 0,
  pts: 0,
  strengthForm: { games: 10, points: 0, injured: 0 },
  form: '',
  formInjured: [],
  isCaptain: false,
  avatar: null,
  role: null,
  side: null,
  active: true,
  ...over,
});

const ROWS = [
  row({ name: 'Anna', pts: 30, goals: 10, days: 10, role: 'DEF' }),
  row({ name: 'Boris', pts: 20, goals: 4, days: 2, role: 'GK', active: false }),
  row({ name: 'Cleo', pts: 25, goals: 9, days: 20, role: 'DEF' }),
];

describe('statsRows: the place, the threshold, per game and the filters', () => {
  it('places by points, then goals, then name', () => {
    expect(statsRows(ROWS, q()).map(r => [r.name, r.rank])).toEqual([
      ['Anna', 1],
      ['Cleo', 2],
      ['Boris', 3],
    ]);
  });

  it('equal points share a place, the next one counts everybody above (S10.177)', () => {
    const rows = [
      row({ name: 'Anna', pts: 10, goals: 1 }),
      row({ name: 'Boris', pts: 10, goals: 5 }),
      row({ name: 'Cleo', pts: 12 }),
      row({ name: 'Dan', pts: 4 }),
    ];
    expect(statsRows(rows, q()).map(r => [r.name, r.rank])).toEqual([
      ['Cleo', 1],
      ['Boris', 2],
      ['Anna', 2],
      ['Dan', 4],
    ]);
    // Found by the search, a player keeps the shared place
    expect(statsRows(rows, q({ q: 'anna' }))[0].rank).toBe(2);
  });

  it('per game, equal points per game share a place', () => {
    const rows = [
      row({ name: 'Anna', pts: 10, days: 5 }),
      row({ name: 'Boris', pts: 20, days: 10 }),
    ];
    expect(
      statsRows(rows, q({ values: 'game', min: 0 })).map(r => r.rank),
    ).toEqual([1, 1]);
  });

  it('per game, the threshold of games leaves out who played less, before the places', () => {
    expect(
      statsRows(ROWS, q({ values: 'game', min: 5 })).map(r => [r.name, r.rank]),
    ).toEqual([
      ['Anna', 1],
      ['Cleo', 2],
    ]);
  });

  it('totals count everyone: the threshold belongs to per game', () => {
    expect(statsRows(ROWS, q({ min: 5 }))).toHaveLength(3);
  });

  it('per game divides the numbers by the games and places by points per game', () => {
    const rows = statsRows(ROWS, q({ values: 'game', min: 0 }));
    expect(rows.map(r => [r.name, r.rank, r.pts])).toEqual([
      ['Boris', 1, 10],
      ['Anna', 2, 3],
      ['Cleo', 3, 1.25],
    ]);
    expect(rows.find(r => r.name === 'Anna')!.goals).toBe(1);
    expect(rows[0].days).toBe(2);
  });

  it('per game divides the goals of each kind too', () => {
    const one = row({
      name: 'Dana',
      days: 4,
      goals: 8,
      foot: 4,
      head: 2,
      pen: 2,
      og: 1,
    });
    expect(statsRows([one], q({ values: 'game', min: 0 }))[0]).toMatchObject({
      goals: 2,
      foot: 1,
      head: 0.5,
      pen: 0.5,
      og: 0.25,
    });
  });

  it('the search keeps the place in the league', () => {
    expect(statsRows(ROWS, q({ q: 'cle' })).map(r => [r.name, r.rank])).toEqual(
      [['Cleo', 2]],
    );
  });

  it('the role, the activity and the captains choose who counts: the places run without gaps', () => {
    expect(
      statsRows(ROWS, q({ role: 'GK', system: 'Positional' })).map(r => [
        r.name,
        r.rank,
      ]),
    ).toEqual([['Boris', 1]]);
    expect(
      statsRows(ROWS, q({ active: true })).map(r => [r.name, r.rank]),
    ).toEqual([
      ['Anna', 1],
      ['Cleo', 2],
    ]);
  });

  it('the role filter is off for a season before S26/27, which has no roles', () => {
    expect(statsRows(ROWS, q({ season: 2026, role: 'GK' }))).toHaveLength(3);
  });

  it('finds by the number and by the name of the person', () => {
    const rows = [
      row({ name: 'Anna', no: 7, person: 'Ivan Petrov' }),
      row({ name: 'Boris', no: 77 }),
    ];
    expect(statsRows(rows, q({ q: '7' })).map(r => r.name)).toEqual(['Anna']);
    expect(statsRows(rows, q({ q: 'petrov' })).map(r => r.name)).toEqual([
      'Anna',
    ]);
  });
});

describe('statsRows: the captains', () => {
  it('only the captains, placed among themselves', () => {
    const rows = [
      row({ name: 'Anna', pts: 30 }),
      row({ name: 'Cleo', pts: 20, isCaptain: true }),
    ];
    expect(
      statsRows(rows, q({ captains: true })).map(r => [r.name, r.rank]),
    ).toEqual([['Cleo', 1]]);
  });
});

describe('placeTrends: the place against the table before the last game (S10.30)', () => {
  const before = [
    row({ name: 'Anna', pts: 20, goals: 8 }),
    row({ name: 'Cleo', pts: 22, goals: 8 }),
  ];

  it('up is positive, down negative, a newcomer is new', () => {
    const trends = placeTrends(ROWS, before, q());
    expect(trends.get('Anna')).toBe(1);
    expect(trends.get('Cleo')).toBe(-1);
    expect(trends.get('Boris')).toBe('new');
  });

  it('catching up with a player above takes his place (S10.177)', () => {
    const trends = placeTrends(
      [row({ name: 'Anna', pts: 5, goals: 3 }), row({ name: 'Boris', pts: 5 })],
      [row({ name: 'Anna', pts: 5, goals: 3 }), row({ name: 'Boris', pts: 2 })],
      q(),
    );
    expect(trends.get('Anna')).toBe(0);
    expect(trends.get('Boris')).toBe(1);
  });

  it('the search does not move the places of the trend', () => {
    const trends = placeTrends(ROWS, before, q({ q: 'cleo' }));
    expect(trends.get('Anna')).toBe(1);
  });

  it('a range of one game has no trend at all', () => {
    expect(placeTrends(ROWS, null, q()).size).toBe(0);
  });
});

describe('the main position: the filter of the wizard with roles and sides (S10.113)', () => {
  const rows = [
    row({ name: 'Anna', pts: 30, role: 'DEF', side: 'SEA' }),
    row({ name: 'Cleo', pts: 25, role: 'DEF', side: 'DUNE' }),
    row({ name: 'Dan', pts: 20, role: null }),
  ];
  const pos = (role: string) => q({ system: 'Positional', role });

  it('a role keeps both sides, a code one side, None who has no role', () => {
    expect(statsRows(rows, pos('DEF')).map(r => r.name)).toEqual([
      'Anna',
      'Cleo',
    ]);
    const code = POSITION_DETAILS.find(
      d => d.role === 'DEF' && d.side === 'sea',
    )!.short;
    expect(statsRows(rows, pos(code)).map(r => r.name)).toEqual(['Anna']);
    expect(statsRows(rows, pos('None')).map(r => r.name)).toEqual(['Dan']);
  });
});
