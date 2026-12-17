// One role per person (ADR 0030, S10.96): who had several keeps the highest
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

interface Report {
  applied: boolean;
  people: { id: string; name: string; from: string[]; to: string }[];
  changed: number;
}

describe('API: POST /migrations/keep-highest-role', () => {
  let t: TestApp;

  const run = async (body?: Record<string, unknown>): Promise<Report> => {
    const res = await t
      .api()
      .post('/rest/migrations/keep-highest-role')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data as Report;
  };
  const rolesOf = async (email: string) => {
    const user = await t
      .model('User')
      .findOne({ email })
      .populate('roles')
      .lean<{ roles: { name: string }[]; tokenVersion?: number }>();
    return user!.roles.map(r => r.name).sort();
  };

  beforeAll(async () => {
    t = await createTestApp();
    const ids = Object.fromEntries(
      (
        await t.model('Role').find().lean<{ _id: unknown; name: string }[]>()
      ).map(r => [r.name, r._id]),
    );
    await t.model('User').create([
      {
        name: 'Many',
        surname: 'Roles',
        email: 'many@sfl.test',
        roles: [ids.USER, ids.MODERATOR, ids.ADMIN],
      },
      {
        name: 'Two',
        surname: 'Roles',
        email: 'two@sfl.test',
        roles: [ids.USER, ids.MODERATOR],
      },
    ]);
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run names the people with several roles and the one they keep', async () => {
    const report = await run();

    expect(report).toMatchObject({ applied: false, changed: 0 });
    expect(report.people).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Many Roles', to: 'ADMIN' }),
        expect.objectContaining({ name: 'Two Roles', to: 'MODERATOR' }),
      ]),
    );
    expect(report.people).toHaveLength(2);
    expect(await rolesOf('two@sfl.test')).toEqual(['MODERATOR', 'USER']);
  });

  it('apply keeps the highest role and ends the sessions', async () => {
    const before = await t
      .model('User')
      .findOne({ email: 'two@sfl.test' })
      .lean<{ tokenVersion?: number }>();

    expect(await run({ apply: true })).toMatchObject({
      applied: true,
      changed: 2,
    });

    expect(await rolesOf('many@sfl.test')).toEqual(['ADMIN']);
    expect(await rolesOf('two@sfl.test')).toEqual(['MODERATOR']);
    const after = await t
      .model('User')
      .findOne({ email: 'two@sfl.test' })
      .lean<{ tokenVersion?: number }>();
    expect(after!.tokenVersion ?? 0).toBe((before!.tokenVersion ?? 0) + 1);
  });

  it('a second run finds nobody', async () => {
    expect(await run({ apply: true })).toMatchObject({
      people: [],
      changed: 0,
    });
  });
});
