import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';

// .devcontainer/seed.cjs fills a local database, and an empty remote one with SFL_ALLOW_REMOTE_DB=1 (ADR 0023)

describe('seed.cjs', { timeout: 60_000 }, () => {
  let mongo: MongoMemoryServer;
  let conn: any;

  beforeAll(async () => {
    process.env.SEED_ADMIN_EMAIL = 'Owner@Example.test';
    mongo = await MongoMemoryServer.create();
    const { mongoose } = createRequire(import.meta.url)(
      '../../../.devcontainer/db.cjs',
    );
    conn = await mongoose
      .createConnection(mongo.getUri(), { dbName: 'seed' })
      .asPromise();
  });
  afterAll(async () => {
    await conn.close();
    await mongo.stop();
  });

  const load = () =>
    createRequire(import.meta.url)('../../../.devcontainer/seed.cjs');

  it('gives the administrator the Google address of SEED_ADMIN_EMAIL, nobody a password (S8.19)', async () => {
    expect(await load().seed(conn.db, { log: () => {} })).toBe(true);

    const users = await conn.db.collection('users').find().toArray();
    // Only the administrator has an email: the players get theirs from an admin
    expect(users.filter((u: any) => u.email).map((u: any) => u.email)).toEqual([
      'owner@example.test',
    ]);
    for (const user of users) expect(user).not.toHaveProperty('password');
  });

  it('does nothing on a database that is not empty', async () => {
    const before = await conn.db.collection('users').countDocuments();

    expect(await load().seed(conn.db, { log: () => {} })).toBe(false);

    expect(await conn.db.collection('users').countDocuments()).toBe(before);
  });
});
