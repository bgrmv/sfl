import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { FEATURE_FLAGS, type FeatureKey } from '@shared/config/feature-flags';

/** A page whose `FF_PAGE_*` flag is off does not exist: the visitor goes to the home page. */
export const featureGuard =
  (key: FeatureKey): CanActivateFn =>
  () =>
    inject(FEATURE_FLAGS)[key].enabled || inject(Router).parseUrl('/home');
