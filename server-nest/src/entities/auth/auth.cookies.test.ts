import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  refreshCookieOptions,
  registrationCookieOptions,
  stateCookieOptions,
} from './auth.cookies';

const config = (STAGE?: string) =>
  ({ get: (key: string) => ({ STAGE })[key] }) as unknown as ConfigService;

describe('cookies of the sign-in', () => {
  afterEach(() => vi.unstubAllEnvs());

  describe.each([
    ['refresh', refreshCookieOptions],
    ['OAuth state', stateCookieOptions],
    ['registration', registrationCookieOptions],
  ])('%s', (_name, options) => {
    it.each(['development', 'test', 'production', undefined])(
      'is Secure in production with STAGE=%s (S13.2)',
      stage => {
        vi.stubEnv('NODE_ENV', 'production');
        expect(options(config(stage)).secure).toBe(true);
      },
    );

    it('is not Secure in the local development: it runs without https', () => {
      vi.stubEnv('NODE_ENV', 'development');
      expect(options(config('development')).secure).toBe(false);
    });

    it('is Secure with an unknown stage', () => {
      vi.stubEnv('NODE_ENV', 'development');
      expect(options(config('staging')).secure).toBe(true);
    });

    it('is always HttpOnly', () => {
      expect(options(config('test')).httpOnly).toBe(true);
    });
  });
});
