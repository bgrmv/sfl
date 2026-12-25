import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { FeatureState } from '@shared/config/feature-state';
import { PAGE_FLAGS, type PagePath } from '@shared/config/page-flags';

/**
 * A page with a flag that is off for the person does not exist: the visitor goes to the home
 * page, the staff to the first page of the admin that is on (`adminHomeGuard`). The flags of
 * the page: `PAGE_FLAGS`. Waits for the flags of the role: right after a sign-in they are on the way.
 */
export const pageGuard =
  (path: PagePath): CanActivateFn =>
  async () => {
    const features = inject(FeatureState);
    const router = inject(Router);
    await features.ready();
    const flags = features.flags();
    return (
      PAGE_FLAGS[path].every(key => flags[key].enabled) ||
      router.parseUrl(path.startsWith('/admin/') ? '/admin' : '/home')
    );
  };
