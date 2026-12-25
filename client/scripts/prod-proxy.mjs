// The local client on the prod API, read-only (S11.14). The dev server proxies /rest
// to PROD_URL, so the browser sees one origin: prod keeps its CORS and its
// SameSite=Strict cookie unchanged. Only reads and the two session routes reach
// prod; the dev server answers everything else itself.

const READS = new Set(['GET', 'HEAD']);
// Exact URLs: a write must not slip through as `/rest/auth/refresh/../../games`
const SESSION_ROUTES = new Set(['/rest/auth/refresh', '/rest/auth/sign-out']);

const READ_ONLY =
  'prod-data mode is read-only (S11.14): writes are not sent to prod.\n';
const NO_GOOGLE =
  'Google sign-in does not work in prod-data mode: prod sends Google back to its own ' +
  'domain. Copy the refreshToken cookie from the prod tab to https://localhost:4200 ' +
  '(path /rest/auth), see docs/development.md.\n';

const OWN_FLAGS =
  'prod-data mode shows the features of the local build, not the ones chosen on prod (ADR 0038).\n';

/** What the dev server does with a request: forward it, or answer it itself. */
export function decide(method, url) {
  const upper = String(method).toUpperCase();

  if (READS.has(upper)) {
    const raw = url.split('?')[0];
    if (new URL(url, 'http://local').pathname !== raw) {
      return { status: 400, message: 'The path is not normalised.\n' };
    }
    if (raw.toLowerCase().startsWith('/rest/auth/google/')) {
      return { status: 403, message: NO_GOOGLE };
    }
    if (raw === '/rest/features') return { status: 404, message: OWN_FLAGS };
    return { allow: true };
  }

  if (upper === 'POST' && SESSION_ROUTES.has(url)) return { allow: true };

  return { status: 405, message: READ_ONLY };
}

/** The proxy configuration of `ng serve`, from the environment (PROD_URL). */
export function buildProxyConfig(env, { log = console.warn } = {}) {
  const raw = env.PROD_URL;
  if (!raw) {
    throw new Error(
      'PROD_URL is not set: pnpm dev:client:prod-data https://<prod address>',
    );
  }
  if (!URL.canParse(raw)) {
    throw new Error(
      'PROD_URL is not an address: expected https://<prod address>',
    );
  }
  const target = new URL(raw);
  if (target.protocol !== 'https:') {
    throw new Error(`PROD_URL must be https, got ${target.protocol}`);
  }
  const origin = target.origin;

  return {
    '/rest': {
      target: origin,
      // The certificate of prod is checked
      secure: true,
      changeOrigin: true,
      // Prod sees its own origin, as from its own page
      headers: { origin },
      // Cookies come back for localhost, with the same path (/rest/auth)
      cookieDomainRewrite: { '*': '' },
      bypass(req, res) {
        const answer = decide(req.method, req.url);
        if (answer.allow) return undefined;

        log(`[prod-data] ${answer.status} ${req.method} ${req.url}`);
        res.statusCode = answer.status;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(answer.message);
        // A string with an ended response: the dev server stops here
        return req.url;
      },
    },
  };
}
