import { describe, expect, it } from 'vitest';
import { FEATURE_KEYS } from '@shared/config/feature-catalog';
import { featureText, searchFeatures } from './feature-search';
import { featureTitle } from './feature-tree';

const all = FEATURE_KEYS.map(key => ({
  key,
  text: featureText(key, ''),
  title: featureTitle(key),
}));
const find = (query: string) => searchFeatures(all, query);
const keys = (query: string) => find(query).found.map(f => f.key);

describe('the search of a flag by the words of a person (S10.208)', () => {
  it('nothing typed: everything', () => {
    expect(keys('  ')).toEqual([...FEATURE_KEYS]);
  });

  it('by the page and the thing, in any order and form', () => {
    expect(keys('comments game')[0]).toBe('FF_PUBLIC_GAME_COMMENTS');
    expect(keys('game comment')).toContain('FF_PUBLIC_GAME_COMMENTS');
    expect(keys('charts on the player page')).toContain(
      'FF_PUBLIC_PLAYER_CHARTS',
    );
    expect(keys('charts on the player page')).not.toContain(
      'FF_PUBLIC_PLAYER_HEADER',
    );
  });

  it('in Russian too', () => {
    expect(keys('комментарии матча')[0]).toBe('FF_PUBLIC_GAME_COMMENTS');
    expect(keys('графики на странице игрока')).toContain(
      'FF_PUBLIC_PLAYER_CHARTS',
    );
    expect(keys('подвал')).toContain('FF_PUBLIC_SHELL_FOOTER');
    expect(keys('дни рождения')).toContain('FF_PUBLIC_HOME_BIRTHDAYS');
  });

  it('by the name in the code, as it is written there', () => {
    expect(keys('FF_PUBLIC_GAME_MVP')).toContain('FF_PUBLIC_GAME_MVP');
    expect(keys('ff_player_captain_h2_h')).toEqual([
      'FF_PUBLIC_PLAYER_CAPTAIN_H2_H',
    ]);
  });

  it('by the name it had before the prefixes (S10.217)', () => {
    expect(keys('FF_PAGE_PLAYERS')).toContain('FF_PUBLIC_PAGE_PLAYERS');
    expect(keys('FF_ADMIN_CONFIRM')).toEqual(['FF_ADMIN_PAGE_GAMES']);
    expect(keys('FF_SEASON_CLOSE')).toContain('FF_ADMIN_PAGE_SEASON_CLOSE');
  });

  it('by the area: public or admin (S10.217)', () => {
    expect(keys('admin players')).not.toContain('FF_PUBLIC_PAGE_PLAYERS');
    expect(keys('публичная игроки')).toContain('FF_PUBLIC_PAGE_PLAYERS');
    expect(keys('публичная игроки')).not.toContain('FF_ADMIN_PAGE_PLAYERS');
  });

  it('there is no such feature: says so and gives the closest', () => {
    for (const query of [
      'comments player profile',
      'комментарии на странице профиля игрока',
    ]) {
      const { found, exact } = find(query);
      expect(exact, query).toBe(false);
      expect(found.length).toBeLessThanOrEqual(5);
      expect(found[0].key, query).toMatch(/COMMENTS/);
      expect(
        found.map(f => f.key),
        query,
      ).toContain('FF_PUBLIC_GAME_COMMENTS');
    }
  });

  it('an unknown word finds nothing', () => {
    expect(find('zzz')).toEqual({ found: [], exact: false });
  });
});
