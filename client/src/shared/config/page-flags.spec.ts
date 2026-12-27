import { describe, expect, it } from 'vitest';
import { flagsOfPage, PAGE_FLAGS } from './page-flags';

describe('the flags of a page by its address (S10.170)', () => {
  it('an address, its parts, a query: the same page', () => {
    expect(flagsOfPage('/media')).toEqual([
      'FF_PUBLIC_PAGE_MEDIA',
      'FF_PUBLIC_MEDIA_PAGE',
    ]);
    expect(flagsOfPage('/media?open=1')).toEqual(flagsOfPage('/media'));
    expect(flagsOfPage(['/games/details', 2026, 4])).toEqual([
      'FF_PUBLIC_PAGE_GAME',
    ]);
  });

  it('an exact address wins over the page of an id', () => {
    expect(flagsOfPage('/admin/players/new')).toEqual([
      'FF_ADMIN_PAGE_NEW_PLAYER',
    ]);
    expect(flagsOfPage(['/admin/players', 'p1'])).toEqual([
      'FF_ADMIN_PAGE_PLAYERS',
    ]);
    expect(flagsOfPage('/compare/systems')).toContain(
      'FF_PUBLIC_PAGE_COMPARE_SYSTEMS',
    );
  });

  it('every page of the admin but its entrance has an ADMIN flag (S10.217)', () => {
    expect(flagsOfPage('/admin/wizard')).toEqual(['FF_ADMIN_PAGE_WIZARD']);
    expect(flagsOfPage('/admin/features')).toEqual(['FF_ADMIN_PAGE_FEATURES']);
    for (const [path, flags] of Object.entries(PAGE_FLAGS))
      for (const flag of flags)
        expect(flag.startsWith('FF_ADMIN_'), `${path}: ${flag}`).toBe(
          path.startsWith('/admin'),
        );
  });

  it('a page without flags is always open', () => {
    for (const link of ['/home', '/sign-in', '/admin']) {
      expect(flagsOfPage(link)).toEqual([]);
    }
  });
});
