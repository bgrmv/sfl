import { TestBed } from '@angular/core/testing';
import { provideRouter, type UrlTree } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from './app.routes';

describe('the old addresses of the lists of games (S10.89)', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({ providers: [provideRouter([])] }),
  );

  const redirect = (path: string) => {
    const to = routes
      .flatMap(r => r.children ?? [])
      .find(r => r.path === path)?.redirectTo;
    expect(typeof to, path).toBe('function');
    return TestBed.runInInjectionContext(() =>
      (to as () => UrlTree)().toString(),
    );
  };

  it('open Games on review with the filter', () => {
    expect(redirect('confirm')).toBe('/admin/review?show=confirm');
    expect(redirect('confirm/mine')).toBe('/admin/review?show=mine');
    expect(redirect('review/mine')).toBe('/admin/review?show=mine');
    expect(redirect('review/confirm')).toBe('/admin/review?show=confirm');
  });
});
