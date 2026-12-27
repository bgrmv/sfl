import { type RankedRole } from '@sfl/domain';
import type { PermissionKey } from '@sfl/schemas';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureState } from '@shared/config/feature-state';
import { PAGE_FLAGS, type PagePath } from '@shared/config/page-flags';

/**
 * The page is for the role or a higher one (thresholds: docs/access-matrix.md, ADR 0030).
 * A guest goes to the sign-in page and comes back to the asked page after it; a
 * signed-in person below the role goes to the games. (The server checks the role
 * again, this only saves the trip.)
 */
export const roleGuard =
  (role: RankedRole): CanActivateFn =>
  (_route, state) => {
    const router = inject(Router);
    const authService = inject(AuthService);

    if (authService.atLeast(role)) return true;

    if (!authService.user()) {
      return router.createUrlTree(['/sign-in'], {
        queryParams: { returnUrl: state.url },
      });
    }
    return router.createUrlTree(['/games']);
  };

/**
 * The page is for those the action is open to (S8.28): the threshold the owner set
 * on the page Roles and permissions. Waits for the list of the person's actions.
 */
export const permissionGuard = (...keys: PermissionKey[]): CanActivateFn => {
  const key = [...keys].sort().join('|');
  // One guard per action: a route reads which action guards it (tests, the matrix)
  const known = PERMISSION_GUARDS.get(key);
  if (known) return known;
  const guard: CanActivateFn = async (_route, state) => {
    const router = inject(Router);
    const authService = inject(AuthService);

    await authService.permissionsReady();
    if (keys.some(k => authService.can(k))) return true;

    if (!authService.user()) {
      return router.createUrlTree(['/sign-in'], {
        queryParams: { returnUrl: state.url },
      });
    }
    return router.createUrlTree(['/games']);
  };
  PERMISSION_GUARDS.set(key, guard);
  return guard;
};
const PERMISSION_GUARDS = new Map<string, CanActivateFn>();

/** Pages of the admin only. */
export const authGuard: CanActivateFn = roleGuard('ADMIN');

/** Where `/admin` leads without its Overview: the first of these that is on and open to the person. */
const ADMIN_HOMES: readonly [PagePath, PermissionKey | null][] = [
  ['/admin/games', null],
  ['/admin/comments', 'comments.moderate'],
  // Its flag cannot be switched off: the admin always gets to the flags (ADR 0038)
  ['/admin/features', 'permissions.manage'],
];

/**
 * The admin dashboard without its Overview (`FF_ADMIN_PAGE_DASHBOARD` off, as on prod)
 * would be an empty page: it opens Games, or another page when Games is off too.
 */
export const adminHomeGuard: CanActivateFn = async () => {
  const features = inject(FeatureState);
  const router = inject(Router);
  const auth = inject(AuthService);
  await Promise.all([features.ready(), auth.permissionsReady()]);
  const flags = features.flags();
  if (flags.FF_ADMIN_PAGE_DASHBOARD.enabled) return true;
  const home = ADMIN_HOMES.find(
    ([path, action]) =>
      PAGE_FLAGS[path].every(key => flags[key].enabled) &&
      (!action || auth.can(action)),
  );
  return router.parseUrl(home?.[0] ?? '/home');
};

/**
 * The admin area is for the staff: a moderator or higher (S10.35). A page for a
 * higher role keeps `editorGuard` or `authGuard` on its own route.
 */
export const staffGuard: CanActivateFn = roleGuard('MODERATOR');
