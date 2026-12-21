import { applyDecorators, SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const IGNORES_ACCESS_TOKEN_KEY = 'ignoresAccessToken';

/**
 * Marks a route (or a whole controller) as accessible without a token.
 * Everything else is closed by the global AuthGuard.
 *
 * A valid access token still identifies the caller; a bad one answers 401, so
 * that the client renews it instead of getting a cut answer (S8.30).
 * `ignoreAccessToken` is for the routes of the session (refresh, sign-out,
 * dev sign-in): they live on the refresh cookie, and an expired access token
 * is the very reason to call them.
 */
export const Public = ({ ignoreAccessToken = false } = {}) =>
  applyDecorators(
    SetMetadata(IS_PUBLIC_KEY, true),
    ...(ignoreAccessToken ? [SetMetadata(IGNORES_ACCESS_TOKEN_KEY, true)] : []),
  );
