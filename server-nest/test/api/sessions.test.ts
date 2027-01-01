import { JwtService } from '@nestjs/jwt';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  ADMIN_EMAIL,
  createTestApp,
  EDITOR_EMAIL,
  MODERATOR_EMAIL,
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

      // The grace time of the previous token is over (a minute, S8.37)
      await t
        .model('Session')
        .updateMany({}, { rotatedAt: new Date(Date.now() - 61_000) });

      expect((await refresh(stolen)).status).toBe(401);
      // The owner is out as well: he signs in again, the thief has nothing
      expect((await refresh(newest)).status).toBe(401);
    });

    // S8.37: the browser closed or the server stopped before the answer arrived
    it('gives the same new token again when its answer was lost', async () => {
      const first = await signIn();
      const lost = refreshCookie(await refresh(first));
      await t
        .model('Session')
        .updateMany({}, { rotatedAt: new Date(Date.now() - 50_000) });

      const again = await refresh(first);

      expect(again.status).toBe(201);
      expect(again.body.data.accessToken).toBeTruthy();
      // One live token, not two: a repeated answer does not prolong the session
      expect(jti(refreshCookie(again))).toBe(jti(lost));
      // Long after the grace time the browser goes on with what it got
      await t
        .model('Session')
        .updateMany({}, { rotatedAt: new Date(Date.now() - 600_000) });
      expect((await refresh(refreshCookie(again))).status).toBe(201);
    });

    it('two tabs that refresh at once both stay in', async () => {
      const first = await signIn();
      const answers = await Promise.all([refresh(first), refresh(first)]);

      expect(answers.map(a => a.status)).toEqual([201, 201]);
      const [one, two] = answers.map(refreshCookie);
      expect(jti(one)).toBe(jti(two));
      expect((await refresh(one)).status).toBe(201);
    });

    it('does not touch the sessions of other devices when one is stolen', async () => {
      const phone = await signIn();
      const stolen = await signIn();
      await refresh(stolen);
      await t
        .model('Session')
        .updateMany({}, { rotatedAt: new Date(Date.now() - 61_000) });

      expect((await refresh(stolen)).status).toBe(401);
      expect((await refresh(phone)).status).toBe(201);
    });

    it('rejects a refresh token of a session that does not exist', async () => {
      const cookie = await signIn();
      await t.model('Session').deleteMany({});

      expect((await refresh(cookie)).status).toBe(401);
    });
  });

  // S13.2: a live access token is no reason to wait 15 minutes
  describe('a change of the account works from the next request', () => {
    const uuid = (id: string) => new Types.UUID(id);
    const as = (token: string) => ({
      read: () =>
        t
          .api()
          .get('/rest/auth/whoami')
          .set('Authorization', `Bearer ${token}`),
      // Open to guests, but the token gives the staff more
      publicRead: () =>
        t.api().get('/rest/players').set('Authorization', `Bearer ${token}`),
      write: () =>
        t
          .api()
          .post('/rest/players')
          .set('Authorization', `Bearer ${token}`)
          .send([]),
    });
    let n = 0;

    /** An account with a live session, and the check that its token is good now. */
    async function person(role: string) {
      const email = `now-${++n}@sfl.test`;
      const doc = await t.model('Role').findOne({ name: role });
      const user = await t.model('User').create({
        email,
        name: 'Now',
        identities: [
          { provider: 'google', sub: `sub-now-${n}`, linkedAt: new Date() },
        ],
        roles: [doc!._id],
      });
      const session = await t.signIn(email);
      expect((await as(session.accessToken).read()).status).toBe(200);
      return { id: String(user._id), ...session };
    }

    async function expectRefused(token: string) {
      for (const send of Object.values(as(token))) {
        const res = await send();
        expect(res.status).toBe(401);
        expect(res.headers['www-authenticate']).toContain('invalid_token');
      }
    }

    it('a lowered role', async () => {
      const { id, accessToken, cookie } = await person('EDITOR');
      const res = await t
        .api()
        .patch(`/rest/users/${id}/roles`)
        .set('Authorization', `Bearer ${t.token}`)
        .send({ role: 'USER' });
      expect(res.status).toBe(200);

      await expectRefused(accessToken);
      expect((await refresh(cookie)).status).toBe(401);
    });

    it('a block', async () => {
      const { id, accessToken } = await person('MODERATOR');
      const res = await t
        .api()
        .post(`/rest/users/${id}/block`)
        .set('Authorization', `Bearer ${t.token}`)
        .send({ reason: 'test of the block' });
      expect(res.status).toBe(200);

      await expectRefused(accessToken);
    });

    it('a block alone is enough, without a new version', async () => {
      const { id, accessToken } = await person('EDITOR');
      await t
        .model('User')
        .updateOne({ _id: uuid(id) }, { blockedAt: new Date() });

      await expectRefused(accessToken);
    });

    it('a detached Google account', async () => {
      const { id, accessToken } = await person('EDITOR');
      const res = await t
        .api()
        .delete(`/rest/users/${id}/google`)
        .set('Authorization', `Bearer ${t.token}`);
      expect(res.status).toBe(200);

      await expectRefused(accessToken);
    });

    it('a deleted account', async () => {
      const { id, accessToken } = await person('EDITOR');
      await t.model('User').deleteOne({ _id: uuid(id) });

      await expectRefused(accessToken);
    });
  });

  // S13.2: a refresh prolongs a session, but not for ever
  describe('the longest life of a session', () => {
    const DAY = 24 * 60 * 60 * 1000;
    const sidOf = (cookie: string) =>
      (jwt.decode(cookie.replace('refreshToken=', '')) as { sid: string }).sid;
    const aged = (cookie: string, days: number) =>
      t
        .model('Session')
        .updateOne(
          { _id: sidOf(cookie) },
          { startedAt: new Date(Date.now() - days * DAY) },
        );

    it('30 days after the sign-in a refresh is 401 and the session is deleted', async () => {
      const cookie = await signIn();
      await aged(cookie, 30);

      expect((await refresh(cookie)).status).toBe(401);
      expect(
        await t.model('Session').countDocuments({ _id: sidOf(cookie) }),
      ).toBe(0);
    });

    it('the last refresh does not reach over the limit, and does not move it', async () => {
      const cookie = await signIn();
      await aged(cookie, 29.5);
      const before = await t.model('Session').findById(sidOf(cookie)).lean();

      const res = await refresh(cookie);

      expect(res.status).toBe(201);
      const after = await t.model('Session').findById(sidOf(cookie)).lean();
      const limit = before!.startedAt.getTime() + 30 * DAY;
      expect(after!.startedAt).toEqual(before!.startedAt);
      expect(after!.expiresAt.getTime()).toBe(limit);
      const { exp } = jwt.decode(
        refreshCookie(res).replace('refreshToken=', ''),
      ) as { exp: number };
      expect(Math.abs(exp * 1000 - limit)).toBeLessThan(5_000);
    });

    it('a session opened before the limit existed ends: its age is unknown', async () => {
      const cookie = await signIn();
      await t
        .model('Session')
        .updateOne({ _id: sidOf(cookie) }, { $unset: { startedAt: 1 } });

      expect((await refresh(cookie)).status).toBe(401);
    });
  });

  // S8.37: a player comes once a week, the staff opens the admin
  describe('how long a session lives without a visit', () => {
    const DAY = 24 * 60 * 60 * 1000;
    const near = (ms: number, days: number) =>
      expect(Math.abs(ms - Date.now() - days * DAY)).toBeLessThan(10_000);

    it.each([
      [USER_EMAIL, 30],
      [MODERATOR_EMAIL, 1],
      [EDITOR_EMAIL, 1],
      [ADMIN_EMAIL, 1],
    ])(
      '%s: %i days, in the token, the cookie and the base',
      async (email, days) => {
        const res = await refresh(await signIn(email));
        const { exp, sid } = jwt.decode<{ exp: number; sid: string }>(
          refreshCookie(res).replace('refreshToken=', ''),
        );
        const session = await t.model('Session').findById(sid).lean();
        const expires = /Expires=([^;]+)/.exec(
          String(res.headers['set-cookie']),
        );

        near(exp * 1000, days);
        near(session!.expiresAt.getTime(), days);
        near(Date.parse(expires![1]), days);
      },
    );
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
