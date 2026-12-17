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

function openAdminHome(dashboard: boolean) {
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
  const result = TestBed.runInInjectionContext(() =>
    guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  );
  return result === true ? true : String(result);
}

describe('the admin dashboard', () => {
  it('is called Admin dashboard', () => {
    expect(admin.title).toBe('Admin dashboard');
  });

  it('without the Overview (prod) opens Games on review, not an empty page', () => {
    expect(openAdminHome(false)).toBe('/admin/review');
  });

  it('with the Overview stays on it', () => {
    expect(openAdminHome(true)).toBe(true);
  });

  it('Missing games is for those games.missing is open to: the server answers it only to them', () => {
    expect(child('missing').canActivate ?? []).toContain(
      permissionGuard('games.missing'),
    );
  });
});
