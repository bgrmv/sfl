import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  type ActivatedRouteSnapshot,
  type CanActivateFn,
  type RouterStateSnapshot,
} from '@angular/router';
import { FEATURE_FLAGS, FEATURES } from '@shared/config/feature-flags';
import { describe, expect, it } from 'vitest';
import { permissionGuard } from './admin.guard';
import { routes } from './app.routes';

const admin = routes.find(r => r.path === 'admin')!;
const child = (path: string) => admin.children!.find(r => r.path === path)!;

async function openAdminHome(dashboard: boolean) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: FEATURE_FLAGS,
        useValue: {
          ...FEATURES,
          FF_ADMIN_DASHBOARD: {
            ...FEATURES.FF_ADMIN_DASHBOARD,
            enabled: dashboard,
          },
        },
      },
    ],
  });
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

  it('with the Overview stays on it', async () => {
    expect(await openAdminHome(true)).toBe(true);
  });

  it('Process games is for those games.missing is open to: the server answers it only to them', () => {
    expect(child('process').canActivate ?? []).toContain(
      permissionGuard('games.missing'),
    );
  });
});
