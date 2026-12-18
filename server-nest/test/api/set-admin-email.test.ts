import { createRequire } from 'node:module';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// .devcontainer/set-admin-email.cjs gives the seeded administrator the Google
// address he signs in with (S8.19; it replaced rotate-admin.cjs of S7.10)

const req = createRequire(import.meta.url);

describe('set-admin-email.cjs', { timeout: 60_000 }, () => {
  let mongo: MongoMemoryServer;
  let conn: any;
  const load = () => req('../../../.devcontainer/set-admin-email.cjs');
  const users = () => conn.db.collection('users');
  const admin = async () => {
    const role = await conn.db.collection('roles').findOne({ name: 'ADMIN' });
    return users().findOne({ roles: role._id });
  };

  beforeAll(async () => {
    delete process.env.SEED_ADMIN_EMAIL;
    mongo = await MongoMemoryServer.create();
    const { mongoose } = req('../../../.devcontainer/db.cjs');
    conn = await mongoose
      .createConnection(mongo.getUri(), { dbName: 'set-admin' })
      .asPromise();
    await req('../../../.devcontainer/seed.cjs').seed(conn.db, {
      log: () => {},
    });
    // An old admin with a password, a Google link and two sessions, one of another user
    await users().updateOne(
      { _id: (await admin())._id },
      {
        $set: {
          password: 'old-hash',
          googleSub: 'old-sub',
          identities: [{ provider: 'google', sub: 'new-form-sub' }],
        },
      },
    );
    await conn.db.collection('sessions').insertMany([
      {
        _id: 's1',
        userId: String((await admin())._id),
        jti: 'a',
        rotatedAt: new Date(),
        expiresAt: new Date(Date.now() + 1e6),
      },
      {
        _id: 's2',
        userId: 'someone-else',
        jti: 'b',
        rotatedAt: new Date(),
        expiresAt: new Date(Date.now() + 1e6),
      },
    ]);
  });
  afterAll(async () => {
    await conn.close();
    await mongo.stop();
  });

  it('refuses a broken address and changes nothing', async () => {
    await expect(
      load().setAdminEmail(conn.db, { to: 'not-an-email' }),
    ).rejects.toThrow(/valid email/);
    expect((await admin()).googleSub).toBe('old-sub');
  });

  it('sets the address in lower case, forgets the Google link and the password, closes his sessions only', async () => {
    const before = await users().countDocuments();

    expect(
      await load().setAdminEmail(conn.db, { to: 'Owner@Gmail.test' }),
    ).toBe(1);

    expect(await users().countDocuments()).toBe(before);
    const after = await admin();
    expect(after.email).toBe('owner@gmail.test');
    expect(after).not.toHaveProperty('googleSub');
    expect(after.identities).toEqual([]);
    expect(after).not.toHaveProperty('password');
    expect(after.tokenVersion).toBe(1);
    expect(
      (await conn.db.collection('sessions').find().toArray()).map(
        (s: any) => s._id,
      ),
    ).toEqual(['s2']);
  });

  it('takes the administrator by OLD_ADMIN_EMAIL, refuses an unknown one', async () => {
    await load().setAdminEmail(conn.db, {
      from: 'OWNER@gmail.test',
      to: 'owner2@gmail.test',
    });
    expect((await admin()).email).toBe('owner2@gmail.test');

    await expect(
      load().setAdminEmail(conn.db, {
        from: 'nobody@gmail.test',
        to: 'x@gmail.test',
      }),
    ).rejects.toThrow(/not found/);
  });

  it('refuses an address of another user', async () => {
    const player = await users().findOne({ name: 'Player' });
    await users().updateOne(
      { _id: player._id },
      { $set: { email: 'taken@gmail.test' } },
    );

    await expect(
      load().setAdminEmail(conn.db, { to: 'taken@gmail.test' }),
    ).rejects.toThrow(/another user/);
  });

  it('asks which one when there are two administrators', async () => {
    const role = await conn.db.collection('roles').findOne({ name: 'ADMIN' });
    await users().insertOne({
      _id: 'second',
      name: 'Second',
      roles: [role._id],
    });

    await expect(
      load().setAdminEmail(conn.db, { to: 'y@gmail.test' }),
    ).rejects.toThrow(/OLD_ADMIN_EMAIL/);
  });
});
