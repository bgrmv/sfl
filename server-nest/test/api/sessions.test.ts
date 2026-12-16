import { JwtService } from '@nestjs/jwt';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  ADMIN_EMAIL,
  createTestApp,
  TEST_ACCESS_SECRET,
  TEST_REFRESH_SECRET,
  TestApp,
  USER_EMAIL,
} from '../helpers/test-app';

// S8.12: sessions and tokens

const jwt = new JwtService();

describe('sessions', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  // A session as the Google callback opens it (S8.19: there is no password)
  const signIn = async (email = ADMIN_EMAIL) => (await t.signIn(email)).cookie;
  const refreshCookie = (res: { headers: Record<string, any> }) =>
    String(res.headers['set-cookie']).split(';')[0];
  // The refresh cookie opens one route: it gives a new access token and the user
  const refresh = (cookie: string) =>
    t.api().post('/rest/auth/refresh').set('Cookie', cookie);

  describe('sign-out', () => {
    it('voids the refresh token: the old cookie answers 401 afterwards', async () => {
      const cookie = await signIn();
      expect((await refresh(cookie)).status).toBe(201);

      await t.api().post('/rest/auth/sign-out').set('Cookie', cookie);

      expect((await refresh(cookie)).status).toBe(401);
    });

    it('ends the session of this device only', async () => {
      const phone = await signIn(USER_EMAIL);
      const laptop = await signIn(USER_EMAIL);

      await t.api().post('/rest/auth/sign-out').set('Cookie', laptop);

      expect((await refresh(laptop)).status).toBe(401);
      expect((await refresh(phone)).status).toBe(201);
    });

    it('does not end the sessions of other users', async () => {
      const admin = await signIn();
      const user = await signIn(USER_EMAIL);

      await t.api().post('/rest/auth/sign-out').set('Cookie', user);

      expect((await refresh(admin)).status).toBe(201);
    });

    it('answers 200 without a cookie and with a garbage cookie', async () => {
      expect((await t.api().post('/rest/auth/sign-out')).status).toBeLessThan(
        300,
      );
      expect(
        (
          await t
            .api()
            .post('/rest/auth/sign-out')
            .set('Cookie', 'refreshToken=garbage')
        ).status,
      ).toBeLessThan(300);
    });
  });

  it('detaching the Google account voids the old sessions (S8.19)', async () => {
    const role = await t.model('Role').findOne({ name: 'USER' });
    const user = await t.model('User').create({
      email: 'changer@sfl.test',
      identities: [
        { provider: 'google', sub: 'sub-of-changer', linkedAt: new Date() },
      ],
      name: 'Changer',
      roles: [role!._id],
    });
    const cookie = await signIn('changer@sfl.test');
    expect((await refresh(cookie)).status).toBe(201);

    const res = await t
      .api()
      .delete(`/rest/users/${user._id}/google`)
      .set('Authorization', `Bearer ${t.token}`);
    expect(res.status).toBe(200);

    expect((await refresh(cookie)).status).toBe(401);
    const after = await t.model('User').findById(user._id).lean();
    expect(after.identities).toEqual([]);
    expect(after.email).toBe('changer@sfl.test');
  });

  it('takes the roles from the database on a refresh: a role change works at once', async () => {
    const cookie = await signIn(USER_EMAIL);
    expect((await refresh(cookie)).body.data.user.roles).toEqual(['USER']);

    const admin = await t.model('Role').findOne({ name: 'ADMIN' });
    await t
      .model('User')
      .updateOne({ email: USER_EMAIL }, { roles: [admin!._id] });

    const after = await refresh(cookie);
    expect(after.body.data.user.roles).toEqual(['ADMIN']);

    // and the other way round, so that the next tests find the user as before
    const role = await t.model('Role').findOne({ name: 'USER' });
    await t
      .model('User')
      .updateOne({ email: USER_EMAIL }, { roles: [role!._id] });
  });

  describe('tokens', () => {
    it('hold only the id, the roles and the version', async () => {
      const { accessToken } = await t.signIn(ADMIN_EMAIL);
      const payload: Record<string, unknown> = jwt.decode(accessToken);

      expect(Object.keys(payload).sort()).toEqual(
        ['_id', 'aud', 'exp', 'iat', 'iss', 'roles', 'tv'].sort(),
      );
      expect(payload).not.toHaveProperty('email');
    });

    it('whoami gives the rest of the user', async () => {
      const { accessToken } = await t.signIn(ADMIN_EMAIL);
      const res = await t
        .api()
        .get('/rest/auth/whoami')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.body.data).toMatchObject({
        email: ADMIN_EMAIL,
        roles: ['ADMIN'],
      });
    });

    it('a refresh token is not an access token and the other way round', async () => {
      const { accessToken, refreshToken } = await t.signIn(ADMIN_EMAIL);

      const asBearer = await t
        .api()
        .get('/rest/auth/whoami')
        .set('Authorization', `Bearer ${refreshToken}`);
      const asCookie = await refresh(`refreshToken=${accessToken}`);

      expect(asBearer.status).toBe(401);
      expect(asCookie.status).toBe(401);
    });

    const claims = { _id: 'x', roles: ['ADMIN'], tv: 0 };
    it.each([
      [
        'another algorithm (HS256)',
        { algorithm: 'HS256', issuer: 'sfl-api', audience: 'sfl-access' },
      ],
      [
        'another issuer',
        { algorithm: 'HS512', issuer: 'someone', audience: 'sfl-access' },
      ],
      [
        'another audience',
        { algorithm: 'HS512', issuer: 'sfl-api', audience: 'sfl-refresh' },
      ],
      ['no issuer and audience', { algorithm: 'HS512' }],
    ] as const)('rejects a token with %s', async (_name, options) => {
      const token = await jwt.signAsync(claims, {
        secret: TEST_ACCESS_SECRET,
        ...options,
      });

      const res = await t
        .api()
        .get('/rest/auth/whoami')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(401);
    });

    it('rejects an unsigned token (alg none)', async () => {
      const part = (value: object) =>
        Buffer.from(JSON.stringify(value)).toString('base64url');
      const token = `${part({ alg: 'none', typ: 'JWT' })}.${part({
        ...claims,
        iss: 'sfl-api',
        aud: 'sfl-access',
      })}.`;

      const res = await t
        .api()
        .get('/rest/auth/whoami')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(401);
    });

    it('rejects a refresh token of another version (a change of roles)', async () => {
      const cookie = await signIn(USER_EMAIL);
      await t
        .model('User')
        .updateOne({ email: USER_EMAIL }, { $inc: { tokenVersion: 1 } });

      expect((await refresh(cookie)).status).toBe(401);
    });
  });

  describe('rotation of the refresh token', () => {
    const jti = (cookie: string) =>
      (jwt.decode(cookie.replace('refreshToken=', '')) as { jti: string }).jti;

    it('gives a new refresh token at every refresh, and the session stays', async () => {
      const first = await signIn();
      const res = await refresh(first);
      const second = refreshCookie(res);

      expect(res.status).toBe(201);
      expect(second).not.toBe(first);
      expect(jti(second)).not.toBe(jti(first));
      expect((await refresh(second)).status).toBe(201);
    });

    it('a replaced token used again after the grace time kills the whole session', async () => {
      const stolen = await signIn();
      const newest = refreshCookie(await refresh(stolen));

      // The grace time of the previous token is over
      await t
        .model('Session')
        .updateMany({}, { rotatedAt: new Date(Date.now() - 60_000) });

      expect((await refresh(stolen)).status).toBe(401);
      // The owner is out as well: he signs in again, the thief has nothing
      expect((await refresh(newest)).status).toBe(401);
    });

    it('lets the previous token through for a few seconds, without a new cookie (two tabs)', async () => {
      const first = await signIn();
      const newest = refreshCookie(await refresh(first));

      const twin = await refresh(first);

      expect(twin.status).toBe(201);
      expect(twin.body.data.accessToken).toBeTruthy();
      expect(twin.headers['set-cookie']).toBeUndefined();
      // the cookie of the first refresh is still the current one
      expect((await refresh(newest)).status).toBe(201);
    });

    it('does not touch the sessions of other devices when one is stolen', async () => {
      const phone = await signIn();
      const stolen = await signIn();
      await refresh(stolen);
      await t
        .model('Session')
        .updateMany({}, { rotatedAt: new Date(Date.now() - 60_000) });

      expect((await refresh(stolen)).status).toBe(401);
      expect((await refresh(phone)).status).toBe(201);
    });

    it('rejects a refresh token of a session that does not exist', async () => {
      const cookie = await signIn();
      await t.model('Session').deleteMany({});

      expect((await refresh(cookie)).status).toBe(401);
    });
  });

  describe('cookie', () => {
    it('is HttpOnly and SameSite, and not Secure in the local stage', async () => {
      const cookie = String(
        (await refresh(await signIn())).headers['set-cookie'],
      );

      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('Path=/rest/auth');
      expect(cookie).toMatch(/SameSite=Strict/i);
      expect(cookie).not.toContain('Secure');
    });
  });
});

describe('cookie outside the local development', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({ STAGE: 'production' });
  });
  afterAll(() => t.close());

  it('is Secure, on a refresh and on sign-out alike', async () => {
    const refreshed = await t
      .api()
      .post('/rest/auth/refresh')
      .set('Cookie', (await t.signIn(ADMIN_EMAIL)).cookie);
    const signOut = await t.api().post('/rest/auth/sign-out');

    expect(String(refreshed.headers['set-cookie'])).toContain('Secure');
    expect(String(signOut.headers['set-cookie'])).toContain('Secure');
  });
});
