import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import type { FeatureKey } from '@shared/config/feature-flags';
import { FeatureState } from '@shared/config/feature-state';

/**
 * A page whose `FF_PAGE_*` flag is off for the person does not exist: the visitor goes
 * to the home page. Waits for the flags of the role: right after a sign-in they are on the way.
 */
export const featureGuard =
  (key: FeatureKey): CanActivateFn =>
  async () => {
    const features = inject(FeatureState);
    const router = inject(Router);
    await features.ready();
    return features.flags()[key].enabled || router.parseUrl('/home');
  };
