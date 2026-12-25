// S13.14: the league keeps an admin who can sign in, also when two requests come
// at once; the card of a player does not touch the photo of the person.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Types } from 'mongoose';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { bearer, createPlayers, editor } from '../helpers/fixtures';
import { ADMIN_EMAIL, createTestApp, TestApp } from '../helpers/test-app';

describe('API: the last admin and the photo of the person (S13.14)', () => {
  let t: TestApp;
  let admin: Types.ObjectId;

  beforeAll(async () => {
    t = await createTestApp();
    admin = (await t.model('Role').findOne({ name: 'ADMIN' }).lean())._id;
  });
  afterAll(() => t.close());

  const users = () => t.model('User').collection;
  const admins = () =>
    users().countDocuments({ roles: admin, blockedAt: { $exists: false } });
  const send = (
    method: 'post' | 'patch' | 'delete',
    path: string,
    body: object,
    auth: string,
  ) => t.api()[method](`/rest${path}`).set('Authorization', auth).send(body);

  let n = 0;
  /** An admin with a player of his own and a live session. */
  async function anAdmin() {
    n += 1;
    const email = `last-admin-${n}@gmail.test`;
    const [player] = await createPlayers(t, 1);
    const { user } = await t.model('Player').findById(player.id).lean();
    await users().updateOne(
      { _id: user },
      { $set: { email, roles: [admin], name: `Admin ${n}` } },
    );
    const { accessToken } = await t.signIn(email);
    return {
      id: String(user),
      playerId: player.id,
      auth: `Bearer ${accessToken}`,
    };
  }

  beforeEach(async () => {
    await users().updateMany(
      { roles: admin, email: { $ne: ADMIN_EMAIL } },
      { $set: { roles: [] } },
    );
  });

  describe('two admins act on each other at once: one stays', () => {
    const attacks = {
      'takes the role': (target: Admin, auth: string) =>
        send('patch', `/users/${target.id}/roles`, { role: 'USER' }, auth),
      blocks: (target: Admin, auth: string) =>
        send(
          'post',
          `/users/${target.id}/block`,
          { reason: 'at the same time' },
          auth,
        ),
      'erases the person': (target: Admin, auth: string) =>
        send('post', `/players/${target.playerId}/anonymize`, {}, auth),
      'archives the player': (target: Admin, auth: string) =>
        send('delete', `/players/${target.playerId}`, {}, auth),
    };
    type Admin = Awaited<ReturnType<typeof anAdmin>>;

    it.each(Object.keys(attacks) as (keyof typeof attacks)[])(
      '%s',
      async name => {
        // The one of the test app must not be the admin who stays
        await users().updateOne(
          { email: ADMIN_EMAIL },
          { $set: { roles: [] } },
        );
        try {
          for (let round = 0; round < 5; round++) {
            await users().updateMany({ roles: admin }, { $set: { roles: [] } });
            const [a, b] = [await anAdmin(), await anAdmin()];
            const answers = await Promise.all([
              attacks[name](b, a.auth),
              attacks[name](a, b.auth),
            ]);
            // An erased person keeps the role: only who can sign in counts
            const left = await users().countDocuments({
              roles: admin,
              blockedAt: { $exists: false },
              archivedAt: { $exists: false },
              email: { $type: 'string' },
            });
            expect(left, JSON.stringify(answers.map(r => r.status))).toBe(1);
          }
        } finally {
          await users().updateOne(
            { email: ADMIN_EMAIL },
            { $set: { roles: [admin] } },
          );
        }
      },
    );
  });

  it('an admin account nobody can sign in to is not the other admin', async () => {
    await users().insertOne({
      _id: new Types.UUID() as never,
      name: '',
      roles: [admin],
    });
    const me = await users().findOne({ email: ADMIN_EMAIL });
    const player = await t
      .model('Player')
      .create({ nickname: 'only-admin', user: me!._id });

    const res = await send(
      'post',
      `/players/${player.id}/anonymize`,
      {},
      bearer(t),
    );

    expect(res.status).toBe(400);
    expect((await users().findOne({ _id: me!._id }))!.email).toBe(ADMIN_EMAIL);
  });

  it('with a second admin who can sign in the first may go', async () => {
    const [a, b] = [await anAdmin(), await anAdmin()];
    const res = await send(
      'patch',
      `/users/${a.id}/roles`,
      { role: 'USER' },
      b.auth,
    );
    expect(res.status).toBe(200);
    expect(await admins()).toBe(2);
  });

  it('the card of a player does not set the photo of the person', async () => {
    const files = () =>
      readdirSync(join(process.env.MEDIA_DIR!, 'avatars'), { recursive: true })
        .length;
    const image = await sharp({
      create: { width: 90, height: 90, channels: 3, background: '#a33' },
    })
      .png()
      .toBuffer();
    const own = await t
      .api()
      .post('/rest/me/avatar')
      .set('Authorization', bearer(t))
      .attach('file', image, 'me.png');
    expect(own.status).toBe(201);
    const stored = files();

    const [player] = await createPlayers(t, 1);
    const { user } = await t.model('Player').findById(player.id).lean();
    for (const avatar of ['https://other.test/x.png', own.body.data.avatar]) {
      await send(
        'patch',
        `/players/${player.id}`,
        { user: { name: 'Same', avatar } },
        editor(t),
      );
      expect((await users().findOne({ _id: user }))!.avatar).toBeFalsy();
    }
    await send('post', `/players/${player.id}/anonymize`, {}, bearer(t));

    expect(files()).toBe(stored);
  });
});
