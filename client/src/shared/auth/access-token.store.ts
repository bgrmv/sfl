import { Service } from '@angular/core';

/** A token closer to its end than this is renewed before a request (S8.30). */
export const RENEW_BEFORE_MS = 60_000;

/**
 * The access token lives in memory only: not in `localStorage` or
 * `sessionStorage`, where any script of the page (XSS) could read it. A reload
 * loses it, and the app gets a new one from the HttpOnly refresh cookie
 * (`AuthService.restoreSession`).
 */
@Service()
export class AccessTokenStore {
  #token: string | null = null;
  #expiresAt: number | null = null;

  get(): string | null {
    return this.#token;
  }

  set(token: string | null): void {
    this.#token = token;
    this.#expiresAt = token ? expiresAtOf(token) : null;
  }

  /**
   * The token ends within `RENEW_BEFORE_MS`. Only `exp` is read, the signature is
   * the server's business; a token without a readable `exp` is left to the 401.
   */
  isAboutToExpire(now = Date.now()): boolean {
    return this.#expiresAt !== null && this.#expiresAt - now < RENEW_BEFORE_MS;
  }
}

/** `exp` of a JWT in milliseconds, or null when the token is not a readable JWT. */
function expiresAtOf(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const { exp } = JSON.parse(json) as { exp?: unknown };
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}
