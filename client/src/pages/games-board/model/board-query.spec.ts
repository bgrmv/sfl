import { describe, expect, it } from 'vitest';
import { boardQuery, parseBoardQuery } from './board-query';

const seasons = ['2026', '2025', '2024'];

describe('games list in the URL (S10.1)', () => {
  it('takes the season from the address', () => {
    expect(parseBoardQuery({ season: '2025' }, seasons)).toEqual({
      season: '2025',
    });
  });

  it('garbage and missing values fall back to the newest season', () => {
    expect(parseBoardQuery({ season: '1999' }, seasons)).toEqual({
      season: '2026',
    });
    expect(parseBoardQuery({}, seasons)).toEqual({ season: '2026' });
  });

  it('the default season leaves the address clean, an old status is dropped (S10.102)', () => {
    expect(boardQuery('2026', seasons[0])).toEqual({
      season: null,
      status: null,
    });
    expect(boardQuery('2025', seasons[0])).toEqual({
      season: '2025',
      status: null,
    });
  });
});
