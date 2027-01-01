import { describe, expect, it } from 'vitest';
import { boardQuery, parseBoardQuery } from './board-query';

const seasons = ['2026', '2025', '2024'];

describe('games list in the URL (S10.1)', () => {
  it('takes the season from the address', () => {
    expect(parseBoardQuery({ season: '2025' }, seasons)).toMatchObject({
      season: '2025',
    });
  });

  it('garbage and missing values fall back to the newest season', () => {
    expect(parseBoardQuery({ season: '1999' }, seasons)).toMatchObject({
      season: '2026',
    });
    expect(parseBoardQuery({}, seasons)).toMatchObject({ season: '2026' });
  });

  it('the default season leaves the address clean, an old status is dropped (S10.102)', () => {
    expect(boardQuery('2026', seasons[0])).toMatchObject({
      season: null,
      status: null,
      drafts: null,
    });
    expect(boardQuery('2025', seasons[0])).toEqual({
      season: '2025',
      status: null,
      drafts: null,
      view: null,
      upsets: null,
    });
  });

  it('keeps the drafts of the staff in the address, nothing else for the default', () => {
    expect(boardQuery('2026', seasons[0], true)).toEqual({
      season: null,
      status: null,
      drafts: '1',
      view: null,
      upsets: null,
    });
    expect(boardQuery('2026', seasons[0]).drafts).toBeNull();
    expect(parseBoardQuery({ drafts: '1' }, seasons).drafts).toBe(true);
    expect(parseBoardQuery({}, seasons).drafts).toBe(false);
  });

  it('keeps the view, the posters are the default (S10.181)', () => {
    expect(parseBoardQuery({}, seasons).view).toBe('posters');
    expect(parseBoardQuery({ view: 'goals' }, seasons).view).toBe('goals');
    expect(parseBoardQuery({ view: 'nonsense' }, seasons).view).toBe('posters');
    expect(
      boardQuery('2026', seasons[0], false, seasons[0], 'table').view,
    ).toBe('table');
    expect(
      boardQuery('2026', seasons[0], false, seasons[0], 'posters').view,
    ).toBeNull();
  });

  it('keeps the unexpected wins (S10.238)', () => {
    expect(parseBoardQuery({ upsets: '1' }, seasons).upsets).toBe(true);
    expect(parseBoardQuery({}, seasons).upsets).toBe(false);
    const address = (upsets: boolean) =>
      boardQuery('2026', seasons[0], false, seasons[0], 'posters', upsets);
    expect(address(true).upsets).toBe('1');
    expect(address(false).upsets).toBeNull();
  });

  it('my own season opens an empty address and is always written (S10.169)', () => {
    expect(parseBoardQuery({}, seasons, '2025').season).toBe('2025');
    expect(parseBoardQuery({ season: '2026' }, seasons, '2025').season).toBe(
      '2026',
    );
    expect(boardQuery('2026', seasons[0], false, '2025').season).toBe('2026');
    expect(boardQuery('2025', seasons[0], false, '2025').season).toBe('2025');
  });
});
