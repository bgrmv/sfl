import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  Router,
  type ActivatedRouteSnapshot,
  type CanActivateFn,
  type Route,
  type RouterStateSnapshot,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { FeatureState } from '@shared/config/feature-state';
import { PAGE_FLAGS } from '@shared/config/page-flags';
import { of } from 'rxjs';
import { staffGuard } from './admin.guard';
import { routes } from './app.routes';

const flatten = (rs: Route[]): Route[] =>
  rs.flatMap(r => [r, ...flatten(r.children ?? [])]);

describe('app routes', () => {
  it(
    'every lazy design route resolves to a component',
    { timeout: 60000 },
    async () => {
      const lazy = flatten(routes).filter(r => r.loadComponent);
      expect(lazy.length).toBeGreaterThan(30);
      for (const r of lazy) {
        const c = await r.loadComponent!();
        expect(c, r.path).toBeTruthy();
      }
    },
  );

  it('the admin area is behind the staff guard only, without a feature flag', () => {
    const admin = routes.find(r => r.path === 'admin');
    expect(admin?.canActivate).toEqual([staffGuard]);
  });

  it('the old addresses of the classic game form open the wizard (S10.81)', () => {
    const games = routes.find(r => r.path === 'games')!.children!;
    const to = (path: string) => games.find(r => r.path === path)?.redirectTo;
    expect(to('create')).toBe('/admin/wizard');
    expect(to('edit/:season/:number')).toBe('/admin/wizard/:season/:number');
  });

  it('keeps the unknown url on the not found page', () => {
    expect(routes.at(-1)?.path).toBe('**');
  });

  it.each([
    '/no-such-page',
    '/games/no-such-page',
    '/rules/no/such/page',
    // The old Material pages are gone (S10.219)
    '/legacy/games',
    '/legacy/players/p1',
  ])(
    '%s opens the not found page with a link to the home page (S8.5)',
    async url => {
      TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);

      const el = harness.routeNativeElement!;
      expect(el.querySelector('h1')?.textContent).toContain('No such page');
      expect(el.querySelector('a[href="/home"]')).not.toBeNull();
      // The list of players that is open in production: `/players` is behind an off flag
      expect(el.querySelector('a[href="/stats"]')).not.toBeNull();
      expect(TestBed.inject(Router).url).toBe(url);
    },
  );

  it('every page except home, sign-in and the unknown url has a feature flag guard', () => {
    const open = ['', 'home', 'sign-in', '**'];
    // A redirect only leads to a page, and that page has the guard
    const pages = routes.filter(
      r => !open.includes(r.path ?? '') && r.redirectTo === undefined,
    );
    for (const r of pages) {
      // Its own guard, or a guard on each page inside
      const guarded = r.canActivate
        ? [r]
        : (r.children ?? []).filter(c => c.redirectTo === undefined);
      expect(guarded.length, r.path).toBeGreaterThan(0);
      for (const page of guarded) {
        expect(
          page.canActivate?.length,
          `${r.path}/${page.path}`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it('the page of a game does not wait for the flag of the list of games (S10.170)', () => {
    const games = routes.find(r => r.path === 'games')!;
    expect(games.canActivate).toBeUndefined();
    const game = games.children!.find(
      r => r.path === 'details/:season/:number',
    );
    expect(game?.canActivate?.length).toBe(1);
  });

  it('every page with flags has its guard, the pages of the admin too (S10.170)', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authStub(['ADMIN']) },
      ],
    });
    const guards = new Map<string, Route['canActivate']>();
    const walk = (rs: Route[], base: string) => {
      for (const r of rs) {
        const path = r.path ? `${base}/${r.path}` : base;
        if (r.canActivate) guards.set(path, r.canActivate);
        walk(r.children ?? [], path);
      }
    };
    walk(routes, '');

    for (const [path, flags] of Object.entries(PAGE_FLAGS)) {
      const parent = path.split('/').slice(0, -1).join('/');
      const own = [...(guards.get(path) ?? []), ...(guards.get(parent) ?? [])];
      for (const flag of flags) {
        TestBed.inject(FeatureState).follow(of({ on: [], off: [flag] }), flag);
        const answers = await Promise.all(
          own.map(guard =>
            TestBed.runInInjectionContext(() =>
              (guard as CanActivateFn)(
                {} as ActivatedRouteSnapshot,
                { url: path } as RouterStateSnapshot,
              ),
            ),
          ),
        );
        expect(answers.map(String), `${path} without ${flag}`).toContain(
          path.startsWith('/admin/') ? '/admin' : '/home',
        );
      }
    }
  });

  it('the comparison of the systems does not wait for the flag of the comparison of players (S10.70)', () => {
    const paths = routes.map(r => r.path);
    expect(paths).toContain('compare/systems');
    expect(paths.indexOf('compare/systems')).toBeLessThan(
      paths.indexOf('compare'),
    );
  });

  it('the page of a player does not wait for the flag of the list of players', () => {
    const players = routes.find(r => r.path === 'players');
    expect(players?.canActivate).toBeUndefined();
    expect(players?.children?.map(r => r.canActivate?.length)).toEqual([1, 1]);
  });

  it('the symbols live under the rules, the old address leads there (S10.113)', () => {
    const symbols = routes.find(r => r.path === 'rules/symbols');
    expect(symbols?.canActivate?.length).toBeGreaterThan(0);
    expect(routes.find(r => r.path === 'symbols')?.redirectTo).toBe(
      'rules/symbols',
    );
    // Before 'rules', so the section page does not swallow the address
    const at = (path: string) => routes.findIndex(r => r.path === path);
    expect(at('rules/symbols')).toBeLessThan(at('rules'));
  });
});
