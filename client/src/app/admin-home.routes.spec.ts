import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  type ActivatedRouteSnapshot,
  type CanActivateFn,
  type RouterStateSnapshot,
} from '@angular/router';
import { FEATURE_FLAGS, FEATURES } from '@shared/config/feature-flags';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { FeatureState } from '@shared/config/feature-state';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { permissionGuard } from './admin.guard';
import { routes } from './app.routes';

const admin = routes.find(r => r.path === 'admin')!;
const child = (path: string) => admin.children!.find(r => r.path === path)!;

async function openAdminHome(
  dashboard: boolean,
  { off = [] as string[], roles = ['ADMIN'] } = {},
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authStub(roles) },
      {
        provide: FEATURE_FLAGS,
        useValue: {
          ...FEATURES,
          FF_ADMIN_PAGE_DASHBOARD: {
            ...FEATURES.FF_ADMIN_PAGE_DASHBOARD,
            enabled: dashboard,
          },
        },
      },
    ],
  });
  TestBed.inject(FeatureState).follow(of({ on: [], off }), 'me');
  const guard = child('').canActivate![0] as CanActivateFn;
  const result = await TestBed.runInInjectionContext(() =>
    guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  );
  return result === true ? true : String(result);
}

describe('the admin dashboard', () => {
  it('is called Dashboard (S10.120)', () => {
    expect(admin.title).toBe('Dashboard');
  });

  it('without the Overview (prod) opens Games, not an empty page', async () => {
    expect(await openAdminHome(false)).toBe('/admin/games');
  });

  it('without Games too the admin still gets to the flags, a moderator to the comments (S10.170)', async () => {
    const off = ['FF_ADMIN_PAGE_GAMES', 'FF_ADMIN_PAGE_COMMENTS'];
    expect(await openAdminHome(false, { off })).toBe('/admin/features');
    expect(
      await openAdminHome(false, { off: [off[0]], roles: ['MODERATOR'] }),
    ).toBe('/admin/comments');
    expect(await openAdminHome(false, { off, roles: ['MODERATOR'] })).toBe(
      '/home',
    );
  });

  it('with the Overview stays on it', async () => {
    expect(await openAdminHome(true)).toBe(true);
  });

  it('Process games is for those games.missing is open to: the server answers it only to them', () => {
    expect(child('process').canActivate ?? []).toContain(
      permissionGuard('games.missing'),
    );
  });
});
