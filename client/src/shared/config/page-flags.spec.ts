import { describe, expect, it } from 'vitest';
import { flagsOfPage } from './page-flags';

describe('the flags of a page by its address (S10.170)', () => {
  it('an address, its parts, a query: the same page', () => {
    expect(flagsOfPage('/media')).toEqual(['FF_PAGE_MEDIA', 'FF_MEDIA_PAGE']);
    expect(flagsOfPage('/media?open=1')).toEqual(flagsOfPage('/media'));
    expect(flagsOfPage(['/games/details', 2026, 4])).toEqual(['FF_PAGE_GAME']);
  });

  it('an exact address wins over the page of an id', () => {
    expect(flagsOfPage('/admin/players/new')).toEqual(['FF_ADMIN_NEW_PLAYER']);
    expect(flagsOfPage(['/admin/players', 'p1'])).toEqual(['FF_ADMIN_PLAYERS']);
    expect(flagsOfPage('/compare/systems')).toContain(
      'FF_PAGE_COMPARE_SYSTEMS',
    );
  });

  it('a page without flags is always open', () => {
    for (const link of ['/home', '/sign-in', '/admin', '/admin/wizard']) {
      expect(flagsOfPage(link)).toEqual([]);
    }
  });
});
