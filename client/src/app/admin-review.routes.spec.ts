import { TestBed } from '@angular/core/testing';
import { provideRouter, type Params, type UrlTree } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from './app.routes';

describe('the old addresses of the lists of games (S10.89, S10.120)', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({ providers: [provideRouter([])] }),
  );

  const redirect = (path: string, queryParams: Params = {}) => {
    const to = routes
      .flatMap(r => r.children ?? [])
      .find(r => r.path === path)?.redirectTo;
    expect(typeof to, path).toBe('function');
    return TestBed.runInInjectionContext(() =>
      (to as (s: { queryParams: Params }) => UrlTree)({
        queryParams,
      }).toString(),
    );
  };

  it('open the cards of Games with the filter', () => {
    expect(redirect('review')).toBe('/admin/games?view=cards&show=review');
    expect(redirect('review', { show: 'mine' })).toBe(
      '/admin/games?view=cards&show=mine',
    );
    expect(redirect('missing')).toBe('/admin/games?view=cards&show=missing');
    expect(redirect('confirm')).toBe('/admin/games?view=cards&show=confirm');
    expect(redirect('confirm/mine')).toBe('/admin/games?view=cards&show=mine');
    expect(redirect('review/mine')).toBe('/admin/games?view=cards&show=mine');
    expect(redirect('review/confirm')).toBe(
      '/admin/games?view=cards&show=confirm',
    );
  });
});
