import { type RankedRole } from '@sfl/domain';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '@shared/auth/auth.service';
import { FEATURE_FLAGS } from '@shared/config/feature-flags';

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

/** Pages of the admin only. */
export const authGuard: CanActivateFn = roleGuard('ADMIN');

/** Pages of an editor or the admin: games, players, accounts (S8.25). */
export const editorGuard: CanActivateFn = roleGuard('EDITOR');

/**
 * The admin dashboard without its Overview (`FF_ADMIN_DASHBOARD` off, as on prod)
 * would be an empty page: it opens Games on review, which every staff member has.
 */
export const adminHomeGuard: CanActivateFn = () =>
  inject(FEATURE_FLAGS).FF_ADMIN_DASHBOARD.enabled ||
  inject(Router).parseUrl('/admin/review');

/**
 * The admin area is for the staff: a moderator or higher (S10.35). A page for a
 * higher role keeps `editorGuard` or `authGuard` on its own route.
 */
export const staffGuard: CanActivateFn = roleGuard('MODERATOR');
