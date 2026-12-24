import { ConfigService } from '@nestjs/config';

/**
 * `Secure` everywhere except the local development and the tests (S8.12), and
 * always in production: a wrong `STAGE` in `.env` must not switch it off (S13.2).
 */
function isSecure(configService: ConfigService): boolean {
  const stage = configService.get<string>('STAGE');
  return (
    process.env.NODE_ENV === 'production' ||
    (stage !== 'development' && stage !== 'test')
  );
}

export function refreshCookieOptions(configService: ConfigService) {
  return {
    httpOnly: true,
    sameSite: true,
    secure: isSecure(configService),
    // The browser sends the cookie to the auth routes only, not to the whole API
    path: '/rest/auth',
  } as const;
}

/** Lax, not Strict: the return from Google is a navigation from another site. */
const laxCookieOptions = (configService: ConfigService, path: string) =>
  ({
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure(configService),
    path,
  }) as const;

/** The `state` of a sign-in with Google (S8.13). */
export const stateCookieOptions = (configService: ConfigService) =>
  laxCookieOptions(configService, '/rest/auth/google');

/** The registration that waits for its form (S8.20). */
export const registrationCookieOptions = (configService: ConfigService) =>
  laxCookieOptions(configService, '/rest/auth/registration');
