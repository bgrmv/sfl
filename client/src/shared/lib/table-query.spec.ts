import { loadTexts } from '@shared/i18n/texts';
import { language, showLanguage } from '@shared/i18n/language';
import { describe, expect, it } from 'vitest';
import {
  OPS,
  TableQuery,
  optionsOf,
  applyFilters,
  sortRows,
  opLabel,
  optionName,
  type FilterField,
} from './table-query';

const fields: FilterField[] = [
  { key: 'name', label: 'Name', type: 'text' },
  { key: 'goals', label: 'Goals', type: 'number' },
];
const rows = [
  { name: 'Anna', goals: 5 },
  { name: 'boris', goals: 12 },
  { name: 'Cleo', goals: 0 },
  { name: 'Dan', goals: null },
];

describe('sortRows', () => {
  it('sorts numbers by value, not as text', () => {
    expect(
      sortRows(rows, { key: 'goals', dir: 'asc' }).map(r => r.goals),
    ).toEqual([0, 5, 12, null]);
    expect(
      sortRows(rows, { key: 'goals', dir: 'desc' }).map(r => r.goals),
    ).toEqual([12, 5, 0, null]);
  });
  it('sorts text without case and keeps empty values last', () => {
    expect(
      sortRows(rows, { key: 'name', dir: 'asc' }).map(r => r.name),
    ).toEqual(['Anna', 'boris', 'Cleo', 'Dan']);
  });
  it('keeps the natural order without a sort and does not mutate', () => {
    expect(sortRows(rows, null)).toEqual(rows);
    sortRows(rows, { key: 'goals', dir: 'desc' });
    expect(rows[0].name).toBe('Anna');
  });
});

describe('applyFilters', () => {
  const run = (f: Parameters<typeof applyFilters>[1]) =>
    applyFilters(rows, f, fields).map(r => r.name);

  it('positive text filters', () => {
    expect(run([{ field: 'name', op: 'contains', value: 'AN' }])).toEqual([
      'Anna',
      'Dan',
    ]);
    expect(run([{ field: 'name', op: 'is', value: 'cleo' }])).toEqual(['Cleo']);
  });
  it('negative text filters', () => {
    expect(run([{ field: 'name', op: 'notContains', value: 'an' }])).toEqual([
      'boris',
      'Cleo',
    ]);
    expect(run([{ field: 'name', op: 'isNot', value: 'anna' }])).toEqual([
      'boris',
      'Cleo',
      'Dan',
    ]);
  });
  it('number filters, positive and negative', () => {
    expect(run([{ field: 'goals', op: 'gte', value: '5' }])).toEqual([
      'Anna',
      'boris',
    ]);
    expect(run([{ field: 'goals', op: 'lt', value: '5' }])).toEqual(['Cleo']);
    expect(run([{ field: 'goals', op: 'isNot', value: '5' }])).toEqual([
      'boris',
      'Cleo',
      'Dan',
    ]);
  });
  it('all filters must hold, an empty value filters nothing', () => {
    expect(
      run([
        { field: 'goals', op: 'gt', value: '0' },
        { field: 'name', op: 'notContains', value: 'b' },
      ]),
    ).toEqual(['Anna']);
    expect(run([{ field: 'name', op: 'contains', value: '' }])).toHaveLength(4);
  });
});

describe('TableQuery', () => {
  it('toggles asc, desc, then back to the natural order', () => {
    const q = new TableQuery(fields);
    q.toggle('goals');
    expect(q.sort()).toEqual({ key: 'goals', dir: 'asc' });
    q.toggle('goals');
    expect(q.sort()?.dir).toBe('desc');
    q.toggle('goals');
    expect(q.sort()).toBeNull();
  });
  it('returns to the initial sort', () => {
    const q = new TableQuery(fields, { key: 'goals', dir: 'desc' });
    q.toggle('name');
    q.toggle('name');
    q.toggle('name');
    expect(q.sort()).toEqual({ key: 'goals', dir: 'desc' });
  });
  it('filters and sorts in one call and removes a filter', () => {
    const q = new TableQuery(fields);
    q.add({ field: 'goals', op: 'gt', value: '0' });
    q.toggle('goals');
    expect(q.apply(rows).map(r => r.name)).toEqual(['Anna', 'boris']);
    q.remove(0);
    expect(q.apply(rows)).toHaveLength(4);
  });
});

describe('a field with choices (S10.102)', () => {
  const games = [
    { n: 1, mvp: ['Anna', 'Boris'], medal: ['Gold'] },
    { n: 2, mvp: ['Boris'], medal: [] },
    { n: 3, mvp: [], medal: [] },
  ];
  const choiceFields = [
    {
      key: 'mvp',
      label: 'MVP',
      type: 'choice' as const,
      options: () => ['Anna', 'Boris'],
    },
    {
      key: 'medal',
      label: 'Medal',
      type: 'choice' as const,
      options: ['Gold', 'Silver', 'Bronze'],
    },
  ];
  const ns = (field: string, op: 'is' | 'isNot', value: string) =>
    applyFilters(games, [{ field, op, value }], choiceFields).map(g => g.n);

  it('is: the list of the row has the value; is not: it has not', () => {
    expect(ns('mvp', 'is', 'Boris')).toEqual([1, 2]);
    expect(ns('mvp', 'isNot', 'boris')).toEqual([3]);
    expect(ns('medal', 'is', 'Gold')).toEqual([1]);
  });

  it('offers the values from a list or from the data, with is and is not only', () => {
    expect(optionsOf(choiceFields[0])).toEqual(['Anna', 'Boris']);
    expect(optionsOf(choiceFields[1])).toEqual(['Gold', 'Silver', 'Bronze']);
    expect(OPS.choice).toEqual(['is', 'isNot']);
  });
});

describe('TableQuery.pick: a value from a ready list (S10.189)', () => {
  it('replaces the former value of the field, leaves the other filters; empty means any', () => {
    const q = new TableQuery([
      { key: 'mvp', label: 'MVP', type: 'choice', options: ['Ann', 'Bob'] },
      { key: 'goals', label: 'Goals', type: 'number' },
    ]);
    q.add({ field: 'goals', op: 'gte', value: '3' });
    q.add({ field: 'mvp', op: 'isNot', value: 'Bob' });
    q.pick('mvp', 'Ann');
    q.pick('mvp', 'Bob');
    expect(q.picked('mvp')).toBe('Bob');
    expect(q.filters().map(f => `${f.field} ${f.op} ${f.value}`)).toEqual([
      'goals gte 3',
      'mvp isNot Bob',
      'mvp is Bob',
    ]);
    q.pick('mvp', '');
    expect(q.picked('mvp')).toBe('');
    expect(q.filters()).toHaveLength(2);
  });
});

describe('the words of a filter (S10.210)', () => {
  it('a condition is in the language of the page, a comparison is its sign', async () => {
    expect(opLabel('isNot')).toBe('is not');
    showLanguage('ru');
    await loadTexts('ru');
    expect(opLabel('isNot')).toBe('не равно');
    expect(opLabel('gte')).toBe('≥');
    showLanguage('en');
  });

  it('a value that is a key keeps the filter when its words change', async () => {
    const field: FilterField = {
      key: 'result',
      label: 'Result',
      type: 'choice',
      options: ['draw'],
      nameOf: () => (language() === 'lv' ? 'neizšķirts' : 'draw'),
    };
    const query = new TableQuery([field]);
    query.pick('result', 'draw');
    showLanguage('lv');
    await loadTexts('lv');
    expect(optionName(field, query.picked('result'))).toBe('neizšķirts');
    expect(query.apply([{ result: 'draw' }, { result: 'one' }])).toHaveLength(
      1,
    );
    showLanguage('en');
    expect(optionName({ key: 'x', label: 'X', type: 'choice' }, 'Kris')).toBe(
      'Kris',
    );
  });
});
