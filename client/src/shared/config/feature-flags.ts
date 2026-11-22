import { InjectionToken, isDevMode } from '@angular/core';
import { environment } from '../../environments/environment';
import {
  FEATURE_CATALOG,
  FEATURE_KEYS,
  type FeatureKey,
  type FeatureMeta,
} from './feature-catalog';

export type { FeatureKey } from './feature-catalog';

/**
 * A feature flag of a block, a menu item, a footer link or a page: `FF_<NAME>`.
 * `enabled` comes from the environment file of the build (dev, staging, prod),
 * `dummy` and `needs` from the catalog. A disabled block is not rendered at all.
 */
export interface FeatureFlag extends FeatureMeta {
  readonly enabled: boolean;
}

export function resolveFeatures(
  enabled: Readonly<Record<FeatureKey, boolean>>,
): Record<FeatureKey, FeatureFlag> {
  return Object.fromEntries(
    FEATURE_KEYS.map(key => [
      key,
      { ...FEATURE_CATALOG[key], enabled: enabled[key] === true },
    ]),
  ) as Record<FeatureKey, FeatureFlag>;
}

export const FEATURES = resolveFeatures(environment.features);

export const FEATURE_FLAGS = new InjectionToken<
  Record<FeatureKey, FeatureFlag>
>('FEATURE_FLAGS', { providedIn: 'root', factory: () => FEATURES });

/** The "dummy" ribbon helps to find blocks that still need real data. */
export const SHOW_DUMMY_MARKERS = new InjectionToken<boolean>(
  'SHOW_DUMMY_MARKERS',
  { providedIn: 'root', factory: () => isDevMode() },
);
