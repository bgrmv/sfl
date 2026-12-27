import { FEATURE_KEYS } from '@shared/config/feature-catalog';
import { flagsOfPage } from '@shared/config/page-flags';
import { describe, expect, it } from 'vitest';
import { FEATURE_PLACES, partnersOf } from './feature-places';

describe('where each flag hangs (S10.171)', () => {
  it('every flag has its words; a flag it needs exists', () => {
    for (const key of FEATURE_KEYS) {
      const { where, link } = FEATURE_PLACES[key];
      expect(where, key).not.toBe('');
      expect(link ?? '/', key).toMatch(/^\//);
      for (const other of where.match(/FF_[A-Z0-9_]+/g) ?? []) {
        expect(FEATURE_KEYS, key).toContain(other);
      }
    }
  });

  it('the flag of a page leads to that page', () => {
    // These two pages need the address of a game and of a player
    const byAddress = [
      'FF_PUBLIC_PAGE_GAME',
      'FF_PUBLIC_PAGE_PLAYER',
      'FF_PUBLIC_PAGE_LEGACY',
    ];
    for (const key of FEATURE_KEYS) {
      const { link } = FEATURE_PLACES[key];
      if (
        !key.startsWith('FF_PUBLIC_PAGE_') ||
        !link ||
        byAddress.includes(key)
      )
        continue;
      expect(flagsOfPage(link), key).toContain(key);
    }
  });

  it('names the other flag of the same page', () => {
    expect(partnersOf('FF_PUBLIC_PAGE_RULES')).toEqual([
      'FF_PUBLIC_RULES_PAGE',
    ]);
    expect(partnersOf('FF_PUBLIC_GAME_MVP')).toEqual([]);
  });
});
