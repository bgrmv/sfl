import { afterEach, describe, expect, it } from 'vitest';

import { createTestApp, TestApp, USER_EMAIL } from '../helpers/test-app';

// S8.19: no passwords. Local development signs in without Google, nowhere else

const devSignIn = (t: TestApp, body: object = {}) =>
  t.api().post('/rest/auth/dev-sign-in').send(body);

const whoami = (t: TestApp, token: string) =>
  t.api().get('/rest/auth/whoami').set('Authorization', `Bearer ${token}`);

// Every test starts a whole app on its own database: slower than the default 5 s under load
describe('development sign-in', { timeout: 30_000 }, () => {
  let t: TestApp;
  const before = process.env.NODE_ENV;
  afterEach(async () => {
    process.env.NODE_ENV = before;
    await t.close();
  });

  it('signs in as the first administrator, with the refresh cookie', async () => {
    t = await createTestApp({ STAGE: 'development' });

    const res = await devSignIn(t);

    expect(res.status).toBe(201);
    expect(String(res.headers['set-cookie'])).toContain('refreshToken=');
    const me = await whoami(t, res.body.data.accessToken);
    expect(me.body.data.roles).toEqual(['ADMIN']);
    // The development admin of the seeder: created before the users of the test
    expect(me.body.data).toMatchObject({ name: 'Admin', email: null });
  });

  it('signs in as the given user', async () => {
    t = await createTestApp({ STAGE: 'development' });
    const user = await t.model('User').findOne({ email: USER_EMAIL }).lean();

    const res = await devSignIn(t, { userId: String(user._id) });

    expect(res.status).toBe(201);
    expect(
      (await whoami(t, res.body.data.accessToken)).body.data.roles,
    ).toEqual(['USER']);
  });

  it('answers 404 for an unknown user and 400 for a bad id', async () => {
    t = await createTestApp({ STAGE: 'development' });

    expect(
      (await devSignIn(t, { userId: '11111111-1111-4111-8111-111111111111' }))
        .status,
    ).toBe(404);
    expect((await devSignIn(t, { userId: 'admin' })).status).toBe(400);
  });

  it('does not exist when STAGE is not development', async () => {
    t = await createTestApp({ STAGE: 'production' });

    const res = await devSignIn(t);

    expect(res.status).toBe(404);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('does not exist in production, even with STAGE=development, and no admin is made', async () => {
    process.env.NODE_ENV = 'production';
    t = await createTestApp({ STAGE: 'development' });

    expect((await devSignIn(t)).status).toBe(404);
    expect(
      await t.model('User').exists({ name: 'Admin', surname: 'Dev' }),
    ).toBeNull();
  });

  it('the seeder adds no admin when one exists, and touches nobody', async () => {
    t = await createTestApp({ STAGE: 'development' });
    const count = await t.model('User').countDocuments();

    await t.app
      .get(
        (await import('../../src/entities/auth/dev-admin.seeder'))
          .DevAdminSeeder,
      )
      .onApplicationBootstrap();

    expect(await t.model('User').countDocuments()).toBe(count);
  });
});
