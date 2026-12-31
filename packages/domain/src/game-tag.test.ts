import { describe, expect, it } from 'vitest';
import {
  gameTag,
  gameTagSlug,
  gameTagSpellings,
  gameTags,
  readGameTag,
} from './game-tag.js';

describe('the tag of the season and the game (S15.26)', () => {
  it('is one: the season, then the number of the game', () => {
    expect(gameTag(2027, 43)).toBe('S26/27-43');
    expect(gameTag(2027)).toBe('S26/27');
    expect(gameTag(2027, null)).toBe('S26/27');
    expect(gameTag(null)).toBe('');
    expect(gameTag(undefined, 43)).toBe('');
  });

  it('a file has two: the season, then the season with the game (S15.34)', () => {
    expect(gameTags(2027, 43)).toEqual([
      { label: 'S26/27', slug: 's26-27' },
      { label: 'S26/27-43', slug: 's26-27-43' },
    ]);
    expect(gameTags(2027, 20261231)).toEqual([
      { label: 'S26/27', slug: 's26-27' },
      { label: '2026-12-31', slug: '2026-12-31' },
    ]);
    expect(gameTags(2027, null)).toEqual([{ label: 'S26/27', slug: 's26-27' }]);
    expect(gameTags(null)).toEqual([]);
    expect(gameTags(undefined, 43)).toEqual([]);
  });

  it.each([
    'S26/27-43',
    '#s26/27-43',
    '26-27-43',
    '26/27 43',
    '26-27 #43',
    '2026/2027 43',
    '2026-27 43',
    '2027-43',
    ' 2027  game 43 ',
    's27 43',
    '26–27, 43',
    '26/27 матч 43',
    '26/27 №43',
  ])('%s is game 43 of S26/27', text => {
    expect(readGameTag(text)).toEqual({ season: 2027, number: 43 });
  });

  it('its address is read back as the same game (S15.29)', () => {
    expect(gameTagSlug(2027, 43)).toBe('s26-27-43');
    expect(readGameTag('s26-27-43')).toEqual({ season: 2027, number: 43 });
    expect(readGameTag(gameTagSlug(2027))).toEqual({ season: 2027 });
  });

  it.each(['S26/27', '26-27', '2026/27', '2027', 's27', '2026-27'])(
    '%s is the whole season',
    text => {
      expect(readGameTag(text)).toEqual({ season: 2027 });
    },
  );

  it.each(['43', '#43', 'game 43', 'матч 43'])(
    '%s is game 43 of any season',
    text => {
      expect(readGameTag(text)).toEqual({ number: 43 });
    },
  );

  it.each(['', '  ', 'rain', '26-28', '0', '54', '2027-54', '26/27-43-1'])(
    '"%s" is neither',
    text => {
      expect(readGameTag(text)).toBeNull();
    },
  );

  it('every spelling a search offers is read back as the same game', () => {
    for (const text of gameTagSpellings(2027, 43)) {
      expect(readGameTag(text), text).toEqual({ season: 2027, number: 43 });
    }
    for (const text of gameTagSpellings(2027)) {
      expect(readGameTag(text), text).toEqual({ season: 2027 });
    }
    expect(gameTagSpellings(2027, 43).join()).toContain('26-27 43');
  });
});
