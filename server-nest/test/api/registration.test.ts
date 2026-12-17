// S8.20, ADR 0027: open registration through Google. An unknown Google account
// gets a 15-minute registration record (only its hash is stored), fills name and
// surname, agrees to the privacy policy and becomes a USER without a player.
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  CLIENT_URL,
  cookieOf,
  GOOGLE_ENV,
  stubGoogle,
  type GoogleAccount,
} from '../helpers/google-stub';
import { createTestApp, TestApp } from '../helpers/test-app';

const REG = 'registration';

let n = 0;
const account = (): GoogleAccount => {
  n += 1;
  return {
    sub: `reg-sub-${n}`,
    email: `Fan-${n}@gmail.test`,
    given_name: 'Ivan',
    family_name: 'Fan',
  };
};

describe('open registration (S8.20)', () => {
  let t: TestApp;
  let google: ReturnType<typeof stubGoogle>;

  beforeAll(async () => {
    t = await createTestApp({ ...GOOGLE_ENV, REGISTRATION_OPEN: 'true' });
    google = stubGoogle();
  });
  afterAll(async () => {
    google.restore();
    await t.close();
  });

  /** Google, then the registration page: the cookie of the registration. */
  async function begin(who = account()) {
    const res = await google.signInWith(t, who);
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(`${CLIENT_URL}/register`);
    const cookie = cookieOf(res, REG);
    expect(cookie).toBeDefined();
    return { who, cookie: cookie!, res };
  }

  const complete = (cookie: string | undefined, body: object) => {
    const call = t.api().post('/rest/auth/registration').send(body);
    return cookie ? call.set('Cookie', cookie) : call;
  };
  const form = { name: 'Ivan', surname: 'Fan', consent: true };

  it('says that registration is open', async () => {
    const res = await t.api().get('/rest/auth/registration');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ open: true, pending: null });
  });

  it('an unknown account gets a registration record, no user yet; only the hash is stored', async () => {
    const users = await t.model('User').countDocuments();
    const { cookie, res } = await begin();

    expect(cookieOf(res, 'refreshToken')).toBeUndefined();
    expect(await t.model('User').countDocuments()).toBe(users);
    const token = cookie.split('=')[1];
    const stored = await t.model('Registration').collection.find().toArray();
    const ids = stored.map(r => String(r._id));
    expect(ids).not.toContain(token);
    expect(ids).toContain(createHash('sha256').update(token).digest('hex'));
    const expires = stored.at(-1)!.expiresAt.getTime() - Date.now();
    expect(expires).toBeGreaterThan(14 * 60_000);
    expect(expires).toBeLessThanOrEqual(15 * 60_000);
  });

  it('the page reads the suggestions of Google for its own registration only', async () => {
    const { cookie } = await begin();

    const res = await t
      .api()
      .get('/rest/auth/registration')
      .set('Cookie', cookie);

    expect(res.body.data.pending).toMatchObject({
      email: expect.stringMatching(/^fan-\d+@gmail\.test$/),
      suggested: { name: 'Ivan', surname: 'Fan' },
    });
  });

  it('the form makes a USER with the Google account, the consent date and a session', async () => {
    const { who, cookie } = await begin();

    const res = await complete(cookie, { ...form, surname: 'Petrov' });

    expect(res.status).toBe(201);
    expect(cookieOf(res, 'refreshToken')).toBeDefined();
    const user = await t
      .model('User')
      .findOne({ 'identities.sub': who.sub })
      .populate<{ roles: { name: string }[] }>('roles')
      .lean<any>();
    expect(user).toMatchObject({
      name: 'Ivan',
      surname: 'Petrov',
      email: who.email.toLowerCase(),
    });
    expect(user.roles.map((r: { name: string }) => r.name)).toEqual(['USER']);
    expect(user.selfRegisteredAt).toBeInstanceOf(Date);
    expect(user.privacyConsentAt).toBeInstanceOf(Date);
    expect(await t.model('Player').exists({ user: user._id })).toBeNull();
    // Spent: the same registration cannot make a second user
    expect((await complete(cookie, form)).status).toBe(404);
  });

  it('a repeat sign-in with the same Google account goes into the same account', async () => {
    const { who, cookie } = await begin();
    await complete(cookie, form);
    const users = await t.model('User').countDocuments();

    const again = await google.signInWith(t, who);

    expect(again.headers.location).toBe(`${CLIENT_URL}/connected`);
    expect(await t.model('User').countDocuments()).toBe(users);
  });

  it.each([
    ['no consent', { ...form, consent: false }],
    ['no name', { ...form, name: ' ' }],
    ['no surname', { ...form, surname: '' }],
    ['a name over 60 characters', { ...form, name: 'x'.repeat(61) }],
  ])('refuses %s with 400 and keeps the registration', async (_name, body) => {
    const { cookie } = await begin();
    expect((await complete(cookie, body)).status).toBe(400);
    expect((await complete(cookie, form)).status).toBe(201);
  });

  it('without the cookie or with an expired record answers 404 and makes nobody', async () => {
    expect((await complete(undefined, form)).status).toBe(404);
    expect((await complete('registration=forged', form)).status).toBe(404);

    const { cookie } = await begin();
    await t
      .model('Registration')
      .collection.updateMany({}, { $set: { expiresAt: new Date(0) } });
    const users = await t.model('User').countDocuments();
    expect((await complete(cookie, form)).status).toBe(404);
    expect(await t.model('User').countDocuments()).toBe(users);
  });

  it('an address an admin already set signs in as before, no registration', async () => {
    const who = account();
    await t.model('User').create({
      name: 'Set by admin',
      email: who.email.toLowerCase(),
      roles: [],
    });
    const res = await google.signInWith(t, who);
    expect(res.headers.location).toBe(`${CLIENT_URL}/connected`);
  });

  it('the person deletes the own account: the name is gone, nobody signs in as it', async () => {
    const { who, cookie } = await begin();
    await complete(cookie, form);
    const user = await t
      .model('User')
      .findOne({ 'identities.sub': who.sub })
      .lean<any>();
    const { accessToken: token } = await t.signIn(who.email.toLowerCase());

    const res = await t
      .api()
      .delete('/rest/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    const after = await t.model('User').findById(user._id).lean<any>();
    expect(after.name).toBe('');
    expect(after.email).toBeUndefined();
    expect(after.identities).toBeUndefined();
    // The same Google account is unknown again: it may register anew
    const again = await google.signInWith(t, who);
    expect(again.headers.location).toBe(`${CLIENT_URL}/register`);
  });

  it('the administrator cannot delete the own account this way', async () => {
    const res = await t
      .api()
      .delete('/rest/me')
      .set('Authorization', `Bearer ${t.token}`);
    expect(res.status).toBe(400);
  });
});

describe('registration closed (S8.20, the default)', () => {
  let t: TestApp;
  let google: ReturnType<typeof stubGoogle>;

  beforeAll(async () => {
    t = await createTestApp(GOOGLE_ENV);
    google = stubGoogle();
  });
  afterAll(async () => {
    google.restore();
    await t.close();
  });

  it('an unknown account is refused as before and the form answers 404', async () => {
    const res = await google.signInWith(t, account());

    expect(res.headers.location).toBe(`${CLIENT_URL}/connect/failed`);
    expect(cookieOf(res, REG)).toBeUndefined();
    expect(await t.model('Registration').countDocuments()).toBe(0);
    expect(
      (
        await t
          .api()
          .post('/rest/auth/registration')
          .send({ name: 'A', surname: 'B', consent: true })
      ).status,
    ).toBe(404);
    expect((await t.api().get('/rest/auth/registration')).body.data).toEqual({
      open: false,
      pending: null,
    });
  });
});
