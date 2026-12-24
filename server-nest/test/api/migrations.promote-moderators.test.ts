// Every Moderator of today becomes an Editor: the new role takes over what moderators did (S8.25, ADR 0030)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer } from '../helpers/fixtures';
import { createTestApp, MODERATOR_EMAIL, TestApp } from '../helpers/test-app';

interface Report {
  applied: boolean;
  people: { id: string; name: string }[];
  promoted: number;
}

describe('API: POST /migrations/promote-moderators-to-editor', () => {
  let t: TestApp;

  const run = async (body?: Record<string, unknown>): Promise<Report> => {
    const res = await t
      .api()
      .post('/rest/migrations/promote-moderators-to-editor')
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
      .lean<{ roles: { name: string }[] }>();
    return user!.roles.map(r => r.name).sort();
  };

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run names the moderators and changes nothing', async () => {
    const report = await run();

    expect(report).toMatchObject({ applied: false, promoted: 0 });
    expect(report.people).toEqual([
      expect.objectContaining({ name: 'Moderator' }),
    ]);
    expect(await rolesOf(MODERATOR_EMAIL)).toEqual(['MODERATOR']);
  });

  it('apply makes them editors and ends their sessions', async () => {
    const user = await t
      .model('User')
      .findOne({ email: MODERATOR_EMAIL })
      .lean<{
        _id: unknown;
        tokenVersion?: number;
      }>();
    await t.model('Session').create({
      _id: 'promote-test-session',
      userId: String(user!._id),
      jti: 'promote-test-jti',
      startedAt: new Date(),
      rotatedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    });

    expect(await run({ apply: true })).toMatchObject({
      applied: true,
      promoted: 1,
    });

    expect(await rolesOf(MODERATOR_EMAIL)).toEqual(['EDITOR']);
    const after = await t.model('User').findById(user!._id).lean<{
      tokenVersion?: number;
    }>();
    // The tokens carry the old version: the next request signs the person out
    expect(after!.tokenVersion ?? 0).toBe((user!.tokenVersion ?? 0) + 1);
    expect(
      await t.model('Session').countDocuments({ userId: String(user!._id) }),
    ).toBe(0);
  });

  it('a second run finds nobody: it is safe to repeat', async () => {
    expect(await run({ apply: true })).toMatchObject({
      people: [],
      promoted: 0,
    });
  });

  it('the ledger keeps counts, not the names', async () => {
    const status = await t
      .api()
      .get('/rest/migrations/status')
      .set('Authorization', bearer(t));
    const entry = status.body.data.find(
      (m: { name: string }) => m.name === 'promote-moderators-to-editor',
    );

    expect(entry).toMatchObject({ kind: 'once', applied: true });
    expect(entry.lastReport).toEqual({ applied: true, people: 0, promoted: 0 });
  });
});
