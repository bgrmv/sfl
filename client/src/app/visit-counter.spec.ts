import { Component, DestroyRef, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, type Routes } from '@angular/router';
import { VISIT_SECTIONS, type VisitInput } from '@sfl/schemas';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeatureState } from '@shared/config/feature-state';
import { routes } from './app.routes';
import { VisitCounterService } from './visit-counter';
import { VISIT_SECTION_OF } from './visit-sections';

@Component({ template: '' })
class PageComponent {}

const page = (path: string) => ({ path, component: PageComponent });

describe('The counter of visits (S9.4)', () => {
  const fetched = vi.fn(() => Promise.resolve(new Response()));
  let now = 0;
  let hidden = false;
  let router: Router;

  const sent = () =>
    (fetched.mock.calls as unknown as [string, RequestInit][]).map(
      ([, init]) => JSON.parse(String(init.body)) as VisitInput,
    );
  const after = (seconds: number, action = 'pointermove') => {
    now += seconds * 1000;
    document.dispatchEvent(new Event(action));
  };
  const show = (visible: boolean) => {
    hidden = !visible;
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const start = () => {
    TestBed.inject(VisitCounterService).watch(
      TestBed.inject(Injector).get(DestroyRef),
    );
  };

  beforeEach(() => {
    now = 1000;
    hidden = false;
    fetched.mockClear();
    vi.stubGlobal('fetch', fetched);
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() =>
      hidden ? 'hidden' : 'visible',
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          page('home'),
          page('captains'),
          { path: 'players', children: [page(''), page(':id')] },
          page('sign-in'),
          { path: 'admin', children: [page('players')] },
        ]),
      ],
    });
    router = TestBed.inject(Router);
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('tells the section and the time when the person goes on', async () => {
    start();
    await router.navigateByUrl('/captains');
    after(30);
    now += 5000;
    await router.navigateByUrl('/home');

    expect(sent()).toEqual([
      { section: 'captains', opened: true, seconds: 35 },
    ]);
  });

  it('a page of a player goes without the player; the next player is another opening', async () => {
    start();
    await router.navigateByUrl('/players/64b7f0f0f0f0f0f0f0f0f0f0');
    await router.navigateByUrl('/players/74b7f0f0f0f0f0f0f0f0f0f0');
    await router.navigateByUrl('/home');

    expect(sent()).toEqual([
      { section: 'player', opened: true, seconds: 0 },
      { section: 'player', opened: true, seconds: 0 },
    ]);
    expect(JSON.stringify(fetched.mock.calls)).not.toContain('b7f0');
  });

  it('goes without cookies, the token and the address of the page, and outlives the page', async () => {
    start();
    await router.navigateByUrl('/home');
    show(false);

    const [url, init] = fetched.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toMatch(/\/visits$/);
    expect(init).toMatchObject({
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
    });
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
  });

  it('a hidden tab sends what there is; the return adds time, not an opening', async () => {
    start();
    await router.navigateByUrl('/home');
    now += 10_000;
    show(false);
    now += 600_000;
    show(true);
    now += 7000;
    show(false);
    show(true);
    show(false);

    expect(sent()).toEqual([
      { section: 'home', opened: true, seconds: 10 },
      { section: 'home', opened: false, seconds: 7 },
    ]);
  });

  it('a filter of the same page is not a new opening', async () => {
    start();
    await router.navigateByUrl('/players');
    await router.navigateByUrl('/players?view=career');
    expect(sent()).toEqual([]);
    show(false);
    expect(sent()).toHaveLength(1);
  });

  it('the admin area and the sign-in are not counted', async () => {
    start();
    await router.navigateByUrl('/admin/players');
    after(20);
    await router.navigateByUrl('/sign-in');
    after(20);
    show(false);
    expect(sent()).toEqual([]);
  });

  it('nothing is sent while the flag is off', async () => {
    TestBed.inject(FeatureState).follow(
      of({ on: [], off: ['FF_PUBLIC_SHELL_VISITS'] }),
      'guest',
    );
    start();
    await router.navigateByUrl('/home');
    show(false);
    expect(sent()).toEqual([]);
  });

  it.each([
    ['Global Privacy Control', { globalPrivacyControl: true }],
    ['Do Not Track', { doNotTrack: '1' }],
    ['a robot', { webdriver: true }],
  ])('%s: the visit is not counted', async (_name, wish) => {
    vi.stubGlobal('navigator', { webdriver: false, ...wish });
    start();
    await router.navigateByUrl('/home');
    show(false);
    expect(sent()).toEqual([]);
  });

  it('a silent server is not an error of the page', async () => {
    fetched.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    start();
    await router.navigateByUrl('/home');
    show(false);
    await Promise.resolve();
    expect(sent()).toHaveLength(1);
  });
});

describe('The sections of the counter (S9.4)', () => {
  const patterns = (list: Routes, base = ''): string[] =>
    list
      .filter(r => r.redirectTo === undefined && r.path !== 'admin')
      .flatMap(r => {
        const path = [base, r.path].filter(Boolean).join('/');
        return r.children ? patterns(r.children, path) : [path];
      });

  it('every page of the site has a section or is left out on purpose', () => {
    expect(Object.keys(VISIT_SECTION_OF).sort()).toEqual(
      [...new Set(patterns(routes))].sort(),
    );
  });

  it('every section the server knows has a page', () => {
    expect(new Set(Object.values(VISIT_SECTION_OF))).toEqual(
      new Set([...VISIT_SECTIONS, null]),
    );
  });
});
