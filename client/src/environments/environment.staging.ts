import { API_URL } from './api-url.generated';
import { DEV_STAGING_FEATURES } from './features.dev-staging';

export const environment = {
  name: 'staging' as const,
  localCredentials: null as { email: string; password: string } | null,
  apiUrl: API_URL,
  features: DEV_STAGING_FEATURES,
};
