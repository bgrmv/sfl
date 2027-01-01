// Claims every token of the API carries and every check requires (S8.12).
// The audiences differ, so a refresh token never passes as an access token.
export const JWT_ALGORITHM = 'HS512' as const;
export const JWT_ISSUER = 'sfl-api';
export const ACCESS_AUDIENCE = 'sfl-access';
export const REFRESH_AUDIENCE = 'sfl-refresh';

/**
 * The key of HS512 is not shorter than its hash (RFC 7518, 3.2; S13.3).
 * Shorter: the app does not start.
 */
export const MIN_SECRET_LENGTH = 64;

/**
 * Lifetime of a refresh token, and of a session after its last refresh, for the
 * staff (a moderator or higher): a lost phone must not open the admin for long.
 */
export const STAFF_REFRESH_TTL_SECONDS = 24 * 60 * 60;

/** The longest life of a session from the sign-in, however often it is refreshed (S13.2). */
export const SESSION_MAX_SECONDS = 30 * 24 * 60 * 60;

/** The same for a player, who comes once a week: the whole life of the session (S8.37). */
export const REFRESH_TTL_SECONDS = SESSION_MAX_SECONDS;

/**
 * The token before the current one still works this long: two tabs may refresh at
 * once, and an answer may be lost when the server restarts, the page is reloaded
 * or the network is gone (S8.37). Not tied to the client: `User-Agent` is copied with the cookie, and the
 * address of a phone changes between Wi-Fi and the mobile network (S13.2).
 */
export const REFRESH_GRACE_SECONDS = 60;

// Invitation link and Google sign-in by redirect (S8.13, ADR 0021)
export const INVITATION_TTL_MS = 24 * 60 * 60 * 1000;
/** How long the user has to come back from the Google page. */
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
export const OAUTH_STATE_COOKIE = 'oauthState';
export const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
export const GOOGLE_ISSUERS = [
  'https://accounts.google.com',
  'accounts.google.com',
];

/** How long a new person has to fill the registration form after Google (S8.20). */
export const REGISTRATION_TTL_MS = 15 * 60 * 1000;
export const REGISTRATION_COOKIE = 'registration';
