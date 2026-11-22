import { API_URL } from './api-url.generated';
import { DEV_STAGING_FEATURES } from './features.dev-staging';

export const environment = {
  name: 'dev' as const,
  // Prefilled into the sign-in form; exists only in the local dev environment
  localCredentials: {
    email: 'admin@sfl.local',
    password: 'admin',
  } as { email: string; password: string } | null,
  apiUrl: API_URL,
  features: DEV_STAGING_FEATURES,
};
