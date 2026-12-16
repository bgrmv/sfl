// The roles of the hierarchy exist in the database: prod had no MODERATOR, and a given role was lost (S8.24)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

interface Report {
  applied: boolean;
  missing: string[];
  created: string[];
}

describe('API: POST /migrations/ensure-roles', () => {
  let t: TestApp;

  const run = async (body?: Record<string, unknown>): Promise<Report> => {
    const res = await t
      .api()
      .post('/rest/migrations/ensure-roles')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data as Report;
  };
  const names = async () =>
    (await t.model('Role').collection.find({}).toArray())
      .map(r => r.name as string)
      .sort();

  beforeAll(async () => {
    t = await createTestApp();
    const roles = t.model('Role').collection;
    await roles.deleteMany({ name: { $in: ['MODERATOR', 'USER'] } });
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run names the missing roles and changes nothing', async () => {
    expect(await run()).toEqual({
      applied: false,
      missing: ['MODERATOR', 'USER'],
      created: [],
    });
    expect(await names()).not.toContain('MODERATOR');
  });

  it('apply creates them and keeps the ids of the roles that were there', async () => {
    const admin = await t.model('Role').collection.findOne({ name: 'ADMIN' });

    expect(await run({ apply: true })).toMatchObject({
      applied: true,
      created: ['MODERATOR', 'USER'],
    });
    expect(await names()).toEqual(
      expect.arrayContaining(['ADMIN', 'MODERATOR', 'USER']),
    );
    expect(
      (await t.model('Role').collection.findOne({ name: 'ADMIN' }))?._id,
    ).toEqual(admin?._id);
  });

  it('is idempotent and recorded in the ledger', async () => {
    expect(await run({ apply: true })).toMatchObject({
      missing: [],
      created: [],
    });
    const status = await t
      .api()
      .get('/rest/migrations/status')
      .set('Authorization', bearer(t));
    const row = status.body.data.find(
      (m: { name: string }) => m.name === 'ensure-roles',
    );
    expect(row).toMatchObject({ applied: true, runs: 2, kind: 'repeatable' });
  });
});
