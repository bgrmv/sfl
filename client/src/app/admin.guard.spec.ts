import { hasAtLeast, type RankedRole } from '@sfl/domain';
import { PERMISSIONS, type PermissionKey } from '@sfl/schemas';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { AuthService } from '@shared/auth/auth.service';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { safeReturnUrl } from '@shared/auth/return-url';

import { authGuard, permissionGuard, staffGuard } from './admin.guard';
import { routes } from './app.routes';

describe('authGuard', () => {
  const user = signal<{ roles: string[] } | null>(null);
  const isAdmin = () => user()?.roles.includes('ADMIN') ?? false;
  const isModerator = () => hasAtLeast(user()?.roles ?? [], 'MODERATOR');
  const atLeast = (role: RankedRole) => hasAtLeast(user()?.roles ?? [], role);
  const can = (key: PermissionKey) => atLeast(PERMISSIONS[key].min);
  const permissionsReady = () => Promise.resolve();
  let router: Router;

  beforeEach(() => {
    user.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            user,
            isAdmin,
            isModerator,
            atLeast,
            can,
            permissionsReady,
          },
        },
      ],
    });
    router = TestBed.inject(Router);
  });

  const run = (url: string) =>
    TestBed.runInInjectionContext(() =>
      authGuard(null as never, { url } as RouterStateSnapshot),
    );

  it('lets an admin in', () => {
    user.set({ roles: ['ADMIN'] });

    expect(run('/games/create')).toBe(true);
  });

  it('sends a guest to the sign-in page and remembers where they went', () => {
    const result = run('/games/create') as UrlTree;

    expect(router.serializeUrl(result)).toBe(
      '/sign-in?returnUrl=%2Fgames%2Fcreate',
    );
  });

  it('sends a signed-in person without the role to the games', () => {
    user.set({ roles: ['USER'] });
    const result = run('/games/create') as UrlTree;

    expect(router.serializeUrl(result)).toBe('/games');
  });

  describe('staffGuard: the admin area is for an admin or a moderator (S10.35)', () => {
    const runStaff = (url: string) =>
      TestBed.runInInjectionContext(() =>
        staffGuard(null as never, { url } as RouterStateSnapshot),
      );

    it('lets an admin and a moderator in, not a plain user, a guest goes to sign-in', () => {
      user.set({ roles: ['ADMIN'] });
      expect(runStaff('/admin')).toBe(true);
      user.set({ roles: ['MODERATOR'] });
      expect(runStaff('/admin')).toBe(true);
      user.set({ roles: ['USER'] });
      expect(router.serializeUrl(runStaff('/admin') as UrlTree)).toBe('/games');
      user.set(null);
      expect(router.serializeUrl(runStaff('/admin/confirm') as UrlTree)).toBe(
        '/sign-in?returnUrl=%2Fadmin%2Fconfirm',
      );
    });

    it('each page of the admin is guarded by the action it serves (S8.28)', () => {
      const admin = routes.find(route => route.path === 'admin')!;
      const guardOf = (path: string) =>
        admin.children!.find(c => c.path === path)!.canActivate ?? [];

      expect(admin.canActivate).toEqual([staffGuard]);
      const actions: Record<string, PermissionKey> = {
        wizard: 'games.edit',
        process: 'games.missing',
        schedule: 'games.missing',
        players: 'players.edit',
        'players/new': 'players.edit',
        connect: 'players.edit',
        users: 'users.roles',
        'users/:id': 'users.roles',
        permissions: 'permissions.manage',
        comments: 'comments.moderate',
        media: 'media.manage',
      };
      for (const [path, key] of Object.entries(actions)) {
        expect(guardOf(path), path).toContain(permissionGuard(key));
      }
      // Who only checks games opens a saved one too (S10.157)
      expect(guardOf('wizard/:season/:number')).toContain(
        permissionGuard('games.edit', 'games.confirm'),
      );
      // Games serves no action: only its flag guards it (S10.170)
      expect(guardOf('games').length).toBe(1);
      expect(guardOf('releases')).toContain(authGuard);
    });

    it('a page opens to those its action is open to, the others go to the games', async () => {
      const run = () =>
        TestBed.runInInjectionContext(() =>
          permissionGuard('games.edit')(
            null as never,
            { url: '/admin/wizard' } as RouterStateSnapshot,
          ),
        );
      user.set({ roles: ['EDITOR'] });
      expect(await run()).toBe(true);
      user.set({ roles: ['MODERATOR'] });
      expect(router.serializeUrl((await run()) as UrlTree)).toBe('/games');
      user.set(null);
      expect(router.serializeUrl((await run()) as UrlTree)).toBe(
        '/sign-in?returnUrl=%2Fadmin%2Fwizard',
      );
    });
  });

  describe('routes', () => {
    const guarded = (path: string) => {
      const [head, ...rest] = path.split('/');
      const parent = routes.find(route => route.path === head);
      const child = parent?.children?.find(c => c.path === rest.join('/'));
      return (
        [
          permissionGuard('games.edit'),
          permissionGuard('games.edit', 'games.confirm'),
        ].some(guard => child?.canActivate?.includes(guard)) || false
      );
    };

    it.each(['admin/wizard', 'admin/wizard/:season/:number'])(
      'guards %s',
      path => expect(guarded(path)).toBe(true),
    );

    it.each([
      'games',
      'games/details/:season/:number',
      'players',
      'players/:id',
    ])('keeps %s public', path => {
      const [head, ...rest] = path.split('/');
      const parent = routes.find(route => route.path === head);
      const child = parent?.children?.find(
        c => c.path === rest.join('/') || (!rest.length && c.path === ''),
      );
      expect(child?.canActivate ?? []).not.toContain(authGuard);
      expect(child?.canActivate ?? []).not.toContain(staffGuard);
    });
  });
});

describe('the way back after the sign-in (S3.10)', () => {
  @Component({ template: '' })
  class Stub {}

  const API = 'https://sfl.com:3001/rest';

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'sign-in', component: Stub },
          { path: 'games', component: Stub },
          { path: 'games/create', component: Stub, canActivate: [authGuard] },
        ]),
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('a guest asks for games/create, signs in as admin and lands there', async () => {
    const router = TestBed.inject(Router);
    const http = TestBed.inject(HttpTestingController);
    const auth = TestBed.inject(AuthService);

    await router.navigateByUrl('/games/create');
    expect(router.url).toBe('/sign-in?returnUrl=%2Fgames%2Fcreate');
    const returnUrl = safeReturnUrl(
      router.parseUrl(router.url).queryParams['returnUrl'],
    );

    // what SignInComponent does: navigate when the sign-in completes
    const landed = new Promise<boolean>(resolve =>
      auth.devSignIn().subscribe(() => {
        void router.navigateByUrl(returnUrl).then(resolve);
      }),
    );
    http.expectOne(`${API}/auth/dev-sign-in`).flush({
      ok: true,
      data: { accessToken: 't' },
    });
    vi.advanceTimersByTime(1500);
    http.expectOne(`${API}/auth/whoami`).flush({
      ok: true,
      data: { id: 'u1', email: 'a@b.c', roles: ['ADMIN'] },
    });

    expect(await landed).toBe(true);
    expect(router.url).toBe('/games/create');
  });
});
