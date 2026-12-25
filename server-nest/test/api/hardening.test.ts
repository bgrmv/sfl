import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, TestApp } from '../helpers/test-app';

// S8.11: rate limits, security headers, no Swagger in production.
// S8.19: the start of a sign-in with Google is limited per address. The start
// answers 302 with the keys of Google and 503 without them: the limit comes first.

const start = (t: TestApp, ip: string) =>
  t.api().get('/rest/auth/google/start').set('X-Forwarded-For', ip);

describe('sign-in rate limit', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({ SIGN_IN_LIMIT: '5', SIGN_IN_WINDOW_SEC: '60' });
    // Behind the proxy the address comes from X-Forwarded-For, as in production
    t.app.getHttpAdapter().getInstance().set('trust proxy', true);
  });
  afterAll(() => t.close());

  it('answers 429 on the 6th start from one address', async () => {
    const statuses: number[] = [];
    for (let i = 1; i <= 6; i++) {
      statuses.push((await start(t, '10.0.0.1')).status);
    }

    expect(statuses.slice(0, 5)).not.toContain(429);
    expect(statuses[5]).toBe(429);
  });

  it('the 429 has the shape of the API and says when to retry', async () => {
    const res = await start(t, '10.0.0.1');

    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({
      ok: false,
      error: { status: 429, code: 'TOO_MANY_REQUESTS' },
    });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('does not block another address', async () => {
    expect((await start(t, '10.0.2.1')).status).not.toBe(429);
  });

  it('does not count the other routes of the API', async () => {
    const res = await t
      .api()
      .get('/rest/auth/whoami')
      .set('X-Forwarded-For', '10.0.0.1')
      .set('Authorization', `Bearer ${t.token}`);

    expect(res.status).toBe(200);
  });
});

// S13.17: a limit belongs to the route, however its address is written
describe('the strict limits count a route, not the text of its address', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({ SIGN_IN_LIMIT: '2', COMMENT_LIMIT: '2' });
    t.app.getHttpAdapter().getInstance().set('trust proxy', true);
  });
  afterAll(() => t.close());

  let address = 0;
  it.each([
    ['get', '/auth/google/start'],
    ['post', '/auth/dev-sign-in'],
    ['post', '/auth/registration'],
    ['post', '/access-requests'],
    ['post', '/comments'],
  ] as const)('%s %s', async (method, path) => {
    const ip = `10.13.17.${++address}`;
    const statuses: number[] = [];
    for (const form of [path, `${path}/`, path.toUpperCase(), `${path}/`]) {
      const res = await t
        .api()
        [method](`/rest${form}`)
        .set('X-Forwarded-For', ip);
      statuses.push(res.status);
    }

    expect(statuses.slice(0, 2)).not.toContain(429);
    expect(statuses.slice(2)).toEqual([429, 429]);
  });

  it('HEAD runs the same start of a sign-in, so it is limited too', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await t
        .api()
        .head('/rest/auth/google/start')
        .set('X-Forwarded-For', '10.13.18.1');
      statuses.push(res.status);
    }

    expect(statuses[2]).toBe(429);
  });

  it('the neighbours of a limited route are not counted', async () => {
    for (let i = 0; i < 4; i++) {
      const res = await t
        .api()
        .get('/rest/comments/queue')
        .set('X-Forwarded-For', '10.13.18.2')
        .set('Authorization', `Bearer ${t.token}`);
      expect(res.status).toBe(200);
    }
  });
});

describe('soft limit of the whole API', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({ API_LIMIT: '10', API_WINDOW_SEC: '60' });
    t.app.getHttpAdapter().getInstance().set('trust proxy', true);
  });
  afterAll(() => t.close());

  it('lets 10 requests through and answers 429 on the 11th', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push(
        (await t.api().get('/rest/teams').set('X-Forwarded-For', '10.0.3.1'))
          .status,
      );
    }

    expect(statuses.slice(0, 10).every(status => status === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe('headers and Swagger', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('sends security headers and does not tell that it is Express', async () => {
    const res = await t.api().get('/rest/teams');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('leaves HSTS and CSP to the proxy', async () => {
    const res = await t.api().get('/rest/teams');

    expect(res.headers['strict-transport-security']).toBeUndefined();
    expect(res.headers['content-security-policy']).toBeUndefined();
  });

  it('has no Swagger in production: GET /rest answers 404', async () => {
    expect((await t.api().get('/rest')).status).toBe(404);
    expect((await t.api().get('/rest-json')).status).toBe(404);
  });
});
