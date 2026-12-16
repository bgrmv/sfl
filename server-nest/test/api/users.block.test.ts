import { Types } from 'mongoose';

import { bearer, createPlayers } from '../helpers/fixtures';
import { ADMIN_EMAIL, createTestApp, TestApp } from '../helpers/test-app';

// S8.21, ADR 0027: an admin blocks an account: the person cannot sign in in
// any way, the sessions end at once, and nothing is changed in their name

const uuid = (id: string) => new Types.UUID(id);

describe('API: blocking a user (S8.21)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const block = (
    id: string,
    body: object = { reason: 'spam in comments' },
    token = bearer(t),
  ) =>
    t
      .api()
      .post(`/rest/users/${id}/block`)
      .set('Authorization', token)
      .send(body);
  const unblock = (id: string, token = bearer(t)) =>
    t
      .api()
      .post(`/rest/users/${id}/unblock`)
      .set('Authorization', token)
      .send({});
  const refresh = (cookie: string) =>
    t.api().post('/rest/auth/refresh').set('Cookie', cookie);

  /** A player's account with a live session. */
  async function account() {
    const [player] = await createPlayers(t, 1);
    const row = await t.model('Player').findById(player.id);
    const userId = String(row.user);
    await t
      .model('User')
      .updateOne(
        { _id: uuid(userId) },
        { email: `${player.nickname.toLowerCase()}@gmail.test` },
      );
    const email = `${player.nickname.toLowerCase()}@gmail.test`;
    return { userId, email, session: await t.signIn(email) };
  }

  it('blocks: the reason and the admin are kept, the sessions end', async () => {
    const { userId, session } = await account();
    const admin = await t.model('User').findOne({ email: ADMIN_EMAIL }).lean();

    const res = await block(userId);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      id: userId,
      blocked: { reason: 'spam in comments' },
    });
    const user = await t.model('User').findById(uuid(userId)).lean();
    expect(user.blockReason).toBe('spam in comments');
    expect(user.blockedBy).toBe(String(admin._id));
    expect(user.blockedAt).toBeInstanceOf(Date);
    expect(await t.model('Session').countDocuments({ userId })).toBe(0);
    expect((await refresh(session.cookie)).status).toBe(401);
  });

  it('a blocked person gets no new session in any way', async () => {
    const { userId, email } = await account();
    await block(userId);

    await expect(t.signIn(email)).rejects.toThrow(/blocked/i);
  });

  it('a still valid access token of a blocked person changes nothing', async () => {
    // An admin: the route below is open to them, so only the block can refuse it
    const { userId, email } = await account();
    const adminRole = await t.model('Role').findOne({ name: 'ADMIN' }).lean();
    await t
      .model('User')
      .updateOne({ _id: uuid(userId) }, { roles: [adminRole._id] });
    const session = await t.signIn(email);
    await block(userId);

    const res = await t
      .api()
      .post('/rest/auth/invitations')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/blocked/i);
  });

  it('a comment sent with the token of a blocked person is refused', async () => {
    const { userId, session } = await account();
    await block(userId);
    const body = {
      gameId: String(new Types.ObjectId()),
      name: 'Me',
      text: 'Hi',
    };

    const res = await t
      .api()
      .post('/rest/comments')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send(body);

    expect(res.status).toBe(403);
    // The block is checked for the person, the route stays open to visitors
    expect((await t.api().post('/rest/comments').send(body)).status).not.toBe(
      403,
    );
  });

  it('the list shows who is blocked and why', async () => {
    const { userId } = await account();
    await block(userId, { reason: 'fake account' });

    const res = await t
      .api()
      .get('/rest/users')
      .set('Authorization', bearer(t));
    const row = res.body.data.find((u: { id: string }) => u.id === userId);

    expect(row.blocked).toMatchObject({ reason: 'fake account' });
    expect(typeof row.blocked.at).toBe('string');
    expect(row).not.toHaveProperty('blockedBy');
  });

  it('unblocks: the person may sign in again', async () => {
    const { userId, email } = await account();
    await block(userId);

    const res = await unblock(userId);

    expect(res.status).toBe(200);
    expect(res.body.data.blocked).toBeNull();
    const user = await t.model('User').findById(uuid(userId)).lean();
    expect(user.blockedAt).toBeUndefined();
    expect(user.blockReason).toBeUndefined();
    await expect(t.signIn(email)).resolves.toHaveProperty('accessToken');
  });

  it('a reason is required', async () => {
    const { userId } = await account();
    expect((await block(userId, {})).status).toBe(400);
    expect((await block(userId, { reason: '  ' })).status).toBe(400);
  });

  it('nobody blocks himself, and the last admin stays', async () => {
    const admin = await t.model('User').findOne({ email: ADMIN_EMAIL }).lean();
    const self = await block(String(admin._id));
    expect(self.status).toBe(400);

    // A second admin may block the first one only if another admin is left
    const { userId, email } = await account();
    const adminRole = await t.model('Role').findOne({ name: 'ADMIN' }).lean();
    await t
      .model('User')
      .updateOne({ _id: uuid(userId) }, { roles: [adminRole._id] });
    const second = (await t.signIn(email)).accessToken;

    const first = await block(String(admin._id), undefined, `Bearer ${second}`);
    expect(first.status).toBe(200);
    expect((await unblock(String(admin._id), `Bearer ${second}`)).status).toBe(
      200,
    );
  });

  it('refuses to block the last admin who is not blocked', async () => {
    const admin = await t.model('User').findOne({ email: ADMIN_EMAIL }).lean();
    const adminRole = await t.model('Role').findOne({ name: 'ADMIN' }).lean();
    const others = await t
      .model('User')
      .find({ roles: adminRole._id, _id: { $ne: admin._id } })
      .lean();
    // Every other admin blocked: the first one is the last. The helper keeps
    // an admin token for 15 minutes, but no admin role in the database
    for (const o of others) {
      await t
        .model('User')
        .updateOne({ _id: o._id }, { blockedAt: new Date() });
    }
    const { userId, email } = await account();
    await t
      .model('User')
      .updateOne({ _id: uuid(userId) }, { roles: [adminRole._id] });
    const helper = (await t.signIn(email)).accessToken;
    await t.model('User').updateOne({ _id: uuid(userId) }, { roles: [] });

    const res = await block(String(admin._id), undefined, `Bearer ${helper}`);
    expect(res.status).toBe(400);
    const after = await t.model('User').findById(admin._id).lean();
    expect(after.blockedAt).toBeUndefined();
  });

  it('answers 404 for an unknown user and 400 for a broken id', async () => {
    expect((await block('11111111-1111-4111-8111-111111111111')).status).toBe(
      404,
    );
    expect((await block('nope')).status).toBe(400);
    expect((await unblock('11111111-1111-4111-8111-111111111111')).status).toBe(
      404,
    );
  });

  it('a plain user cannot block', async () => {
    const { userId } = await account();
    expect(
      (await block(userId, undefined, `Bearer ${t.userToken}`)).status,
    ).toBe(403);
  });

  it('the action is in the log', async () => {
    const { userId } = await account();
    await block(userId);
    await unblock(userId);

    const routes = (await t.model('Audit').find().lean()).map(a => a.route);
    expect(routes).toEqual(
      expect.arrayContaining([
        '/rest/users/:id/block',
        '/rest/users/:id/unblock',
      ]),
    );
  });
});
