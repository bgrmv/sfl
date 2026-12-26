import type { RankingRow } from '@entities/player';
import { describe, expect, it } from 'vitest';
import { peopleSections } from './people';

const row = (id: string, days: number, role: string | null = null) =>
  ({ id, name: id, days, role }) as RankingRow;

describe('people by position (S10.198)', () => {
  const rows = [
    row('anna', 3, 'FWD'),
    row('boris', 9, 'DEF'),
    row('clara', 5),
    row('dan', 9, 'FWD'),
    row('eva', 4),
  ];
  const usual = new Map([
    ['boris', 'FWD'],
    ['eva', 'GK'],
  ]);

  it('the usual position goes first, then the one he started in most often', () => {
    const sections = peopleSections(rows, usual, null);
    expect(sections.map(s => [s.name, s.people.map(p => p.id)])).toEqual([
      ['Forwards', ['boris', 'dan', 'anna']],
      ['Goalkeepers', ['eva']],
      ['Position not set', ['clara']],
    ]);
  });

  it('a chosen position leaves its section only', () => {
    expect(peopleSections(rows, usual, 'GK').map(s => s.key)).toEqual(['GK']);
    expect(peopleSections(rows, usual, 'None').map(s => s.key)).toEqual([
      'None',
    ]);
    expect(peopleSections(rows, usual, 'MID')).toEqual([]);
  });
});
