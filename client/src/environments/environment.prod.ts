import { PROD_FEATURES } from '@sfl/schemas';
import { API_URL } from './api-url.generated';

export const environment = {
  name: 'prod' as const,
  devSignIn: false,
  apiUrl: API_URL,
  // Only for a silent server: who sees a feature is in the database (ADR 0038)
  features: PROD_FEATURES,
};
