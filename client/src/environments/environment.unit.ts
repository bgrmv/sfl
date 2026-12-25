import { FEATURE_KEYS, type FeatureKey } from '@sfl/schemas';
import { API_URL } from './api-url.generated';

export const environment = {
  name: 'unit' as const,
  devSignIn: true,
  apiUrl: API_URL,
  /** Unit tests: every block is on. */
  features: Object.fromEntries(FEATURE_KEYS.map(key => [key, true])) as Record<
    FeatureKey,
    boolean
  >,
};
