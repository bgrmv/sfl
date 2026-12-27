import { FEATURE_KEYS } from '@shared/config/feature-catalog';
import { PAGE_FLAGS } from '@shared/config/page-flags';
import { describe, expect, it } from 'vitest';
import { FEATURE_PLACES } from './feature-places';
import {
  areaOf,
  FEATURE_PAGES,
  FEATURE_SECTIONS,
  featureTitle,
  pageOf,
  readable,
} from './feature-tree';

describe('the tree of the flags: section, page, what is on it (S10.208)', () => {
  it('every flag has its page: a new one without a place fails here', () => {
    const lost = FEATURE_KEYS.filter(key => !pageOf(key));
    expect(lost, 'add the first words of the flag to FEATURE_SECTIONS').toEqual(
      [],
    );
  });

  it('every page of the tree has flags; a page with an address is a real one', () => {
    const used = new Set(FEATURE_KEYS.map(pageOf));
    for (const page of FEATURE_PAGES) {
      expect(used, page.title).toContain(page);
      if (page.path) expect(PAGE_FLAGS, page.title).toHaveProperty([page.path]);
    }
    expect(new Set(FEATURE_PAGES.map(p => p.title)).size).toBe(
      FEATURE_PAGES.length,
    );
  });

  it('the flag of a page stands with the blocks of that page', () => {
    const title = (key: Parameters<typeof pageOf>[0]) => pageOf(key)?.title;
    expect(title('FF_PUBLIC_PAGE_PLAYER')).toBe("A player's page");
    expect(title('FF_PUBLIC_PLAYER_CHARTS')).toBe("A player's page");
    expect(title('FF_PUBLIC_PAGE_PLAYERS')).toBe('Players');
    expect(title('FF_PUBLIC_PAGE_GAME')).toBe("A game's page");
    expect(title('FF_PUBLIC_GAME_COMMENTS')).toBe("A game's page");
    expect(title('FF_PUBLIC_DESIGN_SEASON_RIBBON')).toBe('Games');
    expect(title('FF_PUBLIC_PAGE_COMPARE_SYSTEMS')).toBe('Compare systems');
  });

  it('a flag is called by what it is, not by its name in the code', () => {
    expect(featureTitle('FF_PUBLIC_GAME_COMMENTS')).toBe('The comments');
    expect(featureTitle('FF_PUBLIC_PLAYER_SUMMARY')).toBe('The whole look');
    expect(featureTitle('FF_PUBLIC_PAGE_PLAYER')).toBe('The page');
    expect(featureTitle('FF_ADMIN_MISSING')).toBe(
      'The Saturdays without a game, on Games',
    );
    for (const key of FEATURE_KEYS)
      expect(featureTitle(key), key).not.toMatch(/FF_|^$/);
  });

  it('a hint names another flag in the words of the page', () => {
    expect(readable(FEATURE_PLACES.FF_PUBLIC_GAME_COMMENTS.where)).toBe(
      'A game, the comments; “Content in the admin: Comments” checks them',
    );
  });

  it('two flags of one page are told apart', () => {
    const seen = new Map<string, string>();
    for (const key of FEATURE_KEYS) {
      if (FEATURE_PLACES[key].kind === 'unused') continue;
      const name = `${pageOf(key)?.title}: ${featureTitle(key)}`;
      expect(seen.get(name), `${key}, ${name}`).toBeUndefined();
      seen.set(name, key);
    }
  });

  it('the first word of a flag says its area, and its section agrees (S10.217)', () => {
    for (const section of FEATURE_SECTIONS)
      for (const key of FEATURE_KEYS)
        if (section.pages.includes(pageOf(key)!))
          expect(areaOf(key), key).toBe(section.area);
    // The same page name in both areas is two different pages
    expect(pageOf('FF_PUBLIC_PAGE_PLAYERS')?.title).toBe('Players');
    expect(pageOf('FF_ADMIN_PAGE_PLAYERS')?.title).toBe('Players in the admin');
    expect(pageOf('FF_ADMIN_PAGE_FEATURES')?.title).toBe('Users and rights');
    expect(pageOf('FF_ADMIN_PAGE_WIZARD')?.title).toBe('The wizard of a game');
    // One heading for each area: its sections stand together
    const areas = FEATURE_SECTIONS.map(s => s.area);
    expect(areas.lastIndexOf('PUBLIC')).toBeLessThan(areas.indexOf('ADMIN'));
  });

  it('fits a phone: few sections', () => {
    expect(FEATURE_SECTIONS.length).toBeLessThanOrEqual(8);
  });
});
