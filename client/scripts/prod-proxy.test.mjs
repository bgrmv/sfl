// Run by `pnpm check` (step client:prod-proxy) with `node --test`.
// The local client on the prod API is read-only (S11.14): the dev server forwards
// reads and the two session routes, and answers anything else itself.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildProxyConfig, decide } from './prod-proxy.mjs';

describe('decide', () => {
  it('shows the features of the local build, not of prod (ADR 0038)', () => {
    assert.equal(decide('GET', '/rest/features').status, 404);
    assert.deepEqual(decide('GET', '/rest/features/audiences'), {
      allow: true,
    });
  });

  it('lets reads through', () => {
    assert.deepEqual(decide('GET', '/rest/games?season=2026'), { allow: true });
    assert.deepEqual(decide('HEAD', '/rest/version'), { allow: true });
  });

  it('lets the session routes through: refresh and sign-out', () => {
    assert.deepEqual(decide('POST', '/rest/auth/refresh'), { allow: true });
    assert.deepEqual(decide('POST', '/rest/auth/sign-out'), { allow: true });
  });

  it('answers 405 to every write, so it never reaches prod', () => {
    for (const [method, url] of [
      ['POST', '/rest/games'],
      ['PATCH', '/rest/games/65a1'],
      ['PUT', '/rest/games/65a1'],
      ['DELETE', '/rest/players/65a1'],
      ['POST', '/rest/auth/dev-sign-in'],
      ['OPTIONS', '/rest/games'],
    ]) {
      assert.equal(decide(method, url).status, 405, `${method} ${url}`);
    }
  });

  it('does not let a write hide behind a session route', () => {
    for (const url of [
      '/rest/auth/refresh/../../games',
      '/rest/auth/refresh/%2e%2e/%2e%2e/games',
      '/rest/auth/refresh?x=1',
      '/rest/auth/refresh/',
      '/REST/AUTH/REFRESH',
    ]) {
      assert.equal(decide('POST', url).status, 405, url);
    }
  });

  it('refuses a read whose path is not what prod would see', () => {
    assert.equal(decide('GET', '/rest/games/../users').status, 400);
  });

  it('refuses the Google sign-in: prod sends Google back to its own domain', () => {
    const answer = decide('GET', '/rest/auth/google/start');
    assert.equal(answer.status, 403);
    assert.match(answer.message, /refreshToken/);
  });
});

describe('buildProxyConfig', () => {
  it('needs PROD_URL: the prod address is not kept in the repository', () => {
    assert.throws(() => buildProxyConfig({}), /PROD_URL/);
    assert.throws(
      () => buildProxyConfig({ PROD_URL: 'http://prod.example' }),
      /https/,
    );
  });

  it('forwards /rest to prod with its certificate checked', () => {
    const config = buildProxyConfig({ PROD_URL: 'https://prod.example/' });
    const rest = config['/rest'];
    assert.equal(rest.target, 'https://prod.example');
    assert.equal(rest.secure, true);
    assert.equal(rest.changeOrigin, true);
    assert.equal(rest.headers.origin, 'https://prod.example');
  });

  it('answers a refused request itself and stops it there', () => {
    const rest = buildProxyConfig({ PROD_URL: 'https://prod.example' })[
      '/rest'
    ];
    const res = fakeResponse();
    const result = rest.bypass({ method: 'POST', url: '/rest/games' }, res);
    assert.equal(res.statusCode, 405);
    assert.equal(res.writableEnded, true);
    assert.match(res.body, /read-only/);
    // A string with an ended response: the dev server does not proxy it
    assert.equal(typeof result, 'string');
  });

  it('passes an allowed request on to prod', () => {
    const rest = buildProxyConfig({ PROD_URL: 'https://prod.example' })[
      '/rest'
    ];
    const res = fakeResponse();
    assert.equal(
      rest.bypass({ method: 'GET', url: '/rest/games' }, res),
      undefined,
    );
    assert.equal(res.writableEnded, false);
  });
});

function fakeResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    writableEnded: false,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    end(body = '') {
      this.body = body;
      this.writableEnded = true;
    },
  };
}
