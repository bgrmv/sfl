import { Types } from 'mongoose';

import { createTestApp, TestApp, USER_EMAIL } from '../helpers/test-app';

// S8.19: no passwords. An admin may detach the Google account of a user: the
// next sign-in with Google under the email links a new one

describe('API: users, detach the Google account (S8.19)', () => {
  let t: TestApp;
  let userId: string;

  beforeAll(async () => {
    t = await createTestApp();
    userId = (
      await t.model('User').findOne({ email: USER_EMAIL }).lean()
    )._id.toString();
  });

  afterAll(() => t.close());

  const detach = (id: string, token = t.token) =>
    t
      .api()
      .delete(`/rest/users/${id}/google`)
      .set('Authorization', `Bearer ${token}`);

  it('forgets the account, keeps the email, ends the sessions', async () => {
    await t.model('User').updateOne(
      { _id: new Types.UUID(userId) },
      {
        identities: [
          { provider: 'google', sub: 'sub-of-user', linkedAt: new Date() },
        ],
      },
    );
    const before = await t
      .model('User')
      .findById(new Types.UUID(userId))
      .lean();

    const res = await detach(userId);

    expect(res.status).toBe(200);
    const after = await t.model('User').findById(new Types.UUID(userId)).lean();
    expect(after.identities).toEqual([]);
    expect(after.email).toBe(USER_EMAIL);
    expect(after.tokenVersion).toBe((before.tokenVersion ?? 0) + 1);
  });

  it('answers 403 to a plain user, even for their own id', async () => {
    // The detaching above ended the old session
    const token = await t.renew(t.userToken);
    expect((await detach(userId, token)).status).toBe(403);
  });

  it('answers 404 for an unknown user and 400 for a broken id', async () => {
    expect((await detach('11111111-1111-4111-8111-111111111111')).status).toBe(
      404,
    );
    expect((await detach('nope')).status).toBe(400);
  });

  it('there is no route to set a password any more', async () => {
    const res = await t
      .api()
      .put(`/rest/users/${userId}/password`)
      .set('Authorization', `Bearer ${t.token}`)
      .send({ password: 'long-enough-1' });

    expect(res.status).toBe(404);
  });
});
