import { API_URL } from './api-url.generated';
import { DEV_FEATURES } from './features.dev';

export const environment = {
  name: 'dev' as const,
  // "Dev sign-in" on the sign-in page: a session without Google (S8.19); the
  // server has the route only in local development
  devSignIn: true,
  apiUrl: API_URL,
  features: DEV_FEATURES,
};
