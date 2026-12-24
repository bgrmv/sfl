// A stand-in for Google in API tests (S8.13, S8.20): `fetch` answers the token and
// the keys requests, the ID tokens are signed for real (RS256).
import { createHash, createSign, generateKeyPairSync } from 'node:crypto';
import { expect, vi } from 'vitest';

import type { TestApp } from './test-app';

export const GOOGLE_ENV = {
  GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
  GOOGLE_REDIRECT_URI: 'http://localhost:3001/rest/auth/google/callback',
};
export const CLIENT_URL = 'http://localhost:4200';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

const b64 = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

export interface GoogleAccount {
  sub: string;
  email: string;
  given_name?: string;
  family_name?: string;
  name?: string;
}

/** Installs the stub of `fetch`; call `restore` in `afterAll`. */
export function stubGoogle() {
  const key = generateKeyPairSync('rsa', { modulusLength: 2048 });
  let exchange: { challenge: string; idToken: string } | undefined;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === CERTS_URL) {
        const jwk = key.publicKey.export({ format: 'jwk' });
        return Response.json({ keys: [{ ...jwk, kid: 'k1', alg: 'RS256' }] });
      }
      if (url === TOKEN_URL) {
        const form = new URLSearchParams(String(init?.body));
        const hash = createHash('sha256')
          .update(form.get('code_verifier') ?? '')
          .digest('base64url');
        return exchange && hash === exchange.challenge
          ? Response.json({ id_token: exchange.idToken })
          : Response.json({ error: 'invalid_grant' }, { status: 400 });
      }
      throw new Error(`Unexpected request to ${url}`);
    }),
  );

  const sign = (claims: Record<string, unknown>) => {
    const input = `${b64({ alg: 'RS256', kid: 'k1' })}.${b64(claims)}`;
    const signature = createSign('RSA-SHA256')
      .update(input)
      .sign(key.privateKey);
    return `${input}.${signature.toString('base64url')}`;
  };

  /** Start (by a link, if its token is given), "Google", callback. The callback answer and its cookies. */
  async function signInWith(
    t: TestApp,
    who: GoogleAccount,
    invitation?: string,
  ) {
    const start = await t
      .api()
      .get('/rest/auth/google/start')
      .query(invitation ? { invitation } : {});
    expect(start.status).toBe(302);
    const target = new URL(start.headers.location);
    const now = Math.floor(Date.now() / 1000);
    exchange = {
      challenge: target.searchParams.get('code_challenge')!,
      idToken: sign({
        iss: 'https://accounts.google.com',
        aud: GOOGLE_ENV.GOOGLE_CLIENT_ID,
        email_verified: true,
        nonce: target.searchParams.get('nonce'),
        iat: now,
        exp: now + 600,
        ...who,
      }),
    };
    const cookie = String(start.headers['set-cookie']).split(';')[0];
    const res = await t
      .api()
      .get('/rest/auth/google/callback')
      .query({ code: 'auth-code', state: target.searchParams.get('state') })
      .set('Cookie', cookie);
    exchange = undefined;
    return res;
  }

  return { signInWith, restore: () => vi.unstubAllGlobals() };
}

/** The `name=value` part of a cookie the answer sets, or undefined. */
export function cookieOf(
  res: { headers: Record<string, any> },
  name: string,
): string | undefined {
  const all = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  return all
    .map(c => c.split(';')[0])
    .find(c => c.startsWith(`${name}=`) && c.length > name.length + 1);
}
