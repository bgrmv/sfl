// S8.19, ADR 0026: Google is the only way in. Passwords go; emails go too, except
// the ones of Google accounts and of admins; the email index becomes sparse
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, isSuccess } from '../helpers/fixtures';
import { ADMIN_EMAIL, createTestApp, TestApp } from '../helpers/test-app';

describe('API: POST /migrations/drop-passwords-and-emails', () => {
  let t: TestApp;
  const users = () => t.model('User').collection;

  const run = (body: Record<string, unknown> = {}) =>
    t
      .api()
      .post('/rest/migrations/drop-passwords-and-emails')
      .set('Authorization', bearer(t))
      .send(body);

  beforeAll(async () => {
    t = await createTestApp();
    // The database as before S8.19: a unique index that is not sparse, password hashes
    await users().dropIndex('email_1');
    await users().createIndex({ email: 1 }, { name: 'email_1', unique: true });
    const role = await t.model('Role').findOne({ name: 'USER' }).lean();
    await users().insertMany([
      {
        _id: 'legacy-user' as never,
        email: 'made.up@sfl.lv',
        password: 'sha512-hash',
        passwordAlgorithm: 'sha512',
        tokenVersion: 0,
        roles: [role._id],
      },
      {
        _id: 'linked-user' as never,
        email: 'Real.Person@Gmail.test',
        googleSub: 'sub-of-linked',
        password: '$argon2id$hash',
        passwordAlgorithm: 'argon2id',
        tokenVersion: 0,
        roles: [role._id],
      },
    ]);
  });

  afterAll(() => t.close());

  it('a dry run counts and changes nothing', async () => {
    const res = await run();

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      applied: false,
      total: 6,
      passwords: 2,
      // the made-up one, the plain user, the moderator and the editor; not the admin, not the linked one
      emails: 4,
      adminsWithAccess: 1,
      googleLinks: 1,
      sparseIndex: false,
    });
    expect(await users().countDocuments({ password: { $exists: true } })).toBe(
      2,
    );
  });

  it('refuses to apply while no admin could sign in', async () => {
    await users().updateOne({ email: ADMIN_EMAIL }, { $unset: { email: '' } });
    try {
      const res = await run({ apply: true });

      expect(res.status).toBe(400);
      expect(
        await users().countDocuments({ password: { $exists: true } }),
      ).toBe(2);
    } finally {
      await users().updateOne(
        { name: 'Admin', email: { $exists: false } },
        { $set: { email: ADMIN_EMAIL } },
      );
    }
  });

  it('apply drops the passwords and the made-up emails, keeps the Google and admin ones', async () => {
    const res = await run({ apply: true });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      applied: true,
      passwords: 2,
      emails: 4,
      sparseIndex: true,
    });
    expect(
      await users().countDocuments({
        $or: [
          { password: { $exists: true } },
          { passwordAlgorithm: { $exists: true } },
        ],
      }),
    ).toBe(0);
    const emails = (
      await users()
        .find({ email: { $exists: true } })
        .toArray()
    )
      .map(u => u.email)
      .sort();
    expect(emails).toEqual([ADMIN_EMAIL, 'real.person@gmail.test']);

    // A session opened with a password ends; a Google one stays
    const legacy = await users().findOne({ _id: 'legacy-user' as never });
    const linked = await users().findOne({ _id: 'linked-user' as never });
    expect(legacy!.tokenVersion).toBe(1);
    expect(linked!.tokenVersion).toBe(0);

    // The Google link of S8.13 is an identity now
    expect(linked).not.toHaveProperty('googleSub');
    expect(linked!.identities).toEqual([
      expect.objectContaining({
        provider: 'google',
        sub: 'sub-of-linked',
        email: 'real.person@gmail.test',
      }),
    ]);

    const index = (await users().indexes()).find(i => i.name === 'email_1');
    expect(index).toMatchObject({ unique: true, sparse: true });

    const status = await t
      .api()
      .get('/rest/migrations/status')
      .set('Authorization', bearer(t));
    expect(
      status.body.data.find(
        (m: { name: string }) => m.name === 'drop-passwords-and-emails',
      ),
    ).toMatchObject({ applied: true, runs: 1 });
  });

  it('is idempotent: a second run finds nothing to do', async () => {
    const res = await run({ apply: true });

    expect(res.body.data).toMatchObject({
      passwords: 0,
      emails: 0,
      googleLinks: 0,
      sparseIndex: true,
    });
  });

  it('after it, players without an email do not collide', async () => {
    const res = await t
      .api()
      .post('/rest/players')
      .set('Authorization', bearer(t))
      .send({
        players: [
          { nickname: 'No mail 1', user: { name: 'A', surname: 'One' } },
          { nickname: 'No mail 2', user: { name: 'B', surname: 'Two' } },
        ],
      });

    expect(isSuccess(res.status)).toBe(true);
  });
});
