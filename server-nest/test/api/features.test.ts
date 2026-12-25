// Who sees a feature is kept in the database and changes without a release (S8.29, ADR 0037)
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { bearer, editor, moderator } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

const FLAG = 'FF_PAGE_TAGS';

describe('API: feature flags by role', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());
  // Through the API: the server keeps a copy in memory
  beforeEach(async () => {
    for (const { key } of await stored()) await setAudience(key, null);
  });

  const setAudience = (key: string, audience: unknown, token = bearer(t)) =>
    t
      .api()
      .patch(`/rest/features/${key}`)
      .set('Authorization', token)
      .send({ audience });
  const stored = async () =>
    (
      await t
        .api()
        .get('/rest/features/audiences')
        .set('Authorization', bearer(t))
    ).body.data as { key: string; audience: string }[];
  const seen = async (token?: string) => {
    const request = t.api().get('/rest/features');
    if (token) request.set('Authorization', token);
    const res = await request;
    expect(res.status).toBe(200);
    return res.body.data as { on: string[]; off: string[] };
  };
  const user = () => `Bearer ${t.userToken}`;

  it('without a choice of the owner says nothing: the flags stay as the release has them', async () => {
    expect(await seen()).toEqual({ on: [], off: [] });
    expect(await seen(bearer(t))).toEqual({ on: [], off: [] });
  });

  it('a flag opens step by step: the admin, the moderators, everyone', async () => {
    expect((await setAudience(FLAG, 'ADMIN')).body.data).toEqual({
      key: FLAG,
      audience: 'ADMIN',
    });
    expect((await seen(bearer(t))).on).toEqual([FLAG]);
    expect((await seen(editor(t))).off).toEqual([FLAG]);

    await setAudience(FLAG, 'MODERATOR');
    expect((await seen(editor(t))).on).toEqual([FLAG]);
    expect((await seen(moderator(t))).on).toEqual([FLAG]);
    expect((await seen(user())).off).toEqual([FLAG]);

    await setAudience(FLAG, 'USER');
    expect((await seen(user())).on).toEqual([FLAG]);
    expect((await seen()).off).toEqual([FLAG]);

    await setAudience(FLAG, 'EVERYONE');
    expect((await seen()).on).toEqual([FLAG]);

    await setAudience(FLAG, 'NOBODY');
    expect((await seen(bearer(t))).off).toEqual([FLAG]);
  });

  it('null gives the flag back to the release', async () => {
    await setAudience(FLAG, 'NOBODY');
    const res = await setAudience(FLAG, null);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ key: FLAG, audience: null });
    expect(await stored()).toEqual([]);
    expect(await seen()).toEqual({ on: [], off: [] });
  });

  it('the public answer does not name the audience and is not kept by a cache', async () => {
    await setAudience(FLAG, 'ADMIN');
    const res = await t.api().get('/rest/features');

    expect(JSON.stringify(res.body)).not.toContain('ADMIN');
    expect(res.headers['cache-control']).toBe('private, no-store');
  });

  it('a flag gives no right: the route behind the feature stays closed', async () => {
    await setAudience('FF_ADMIN_SERVER', 'EVERYONE');
    await setAudience('FF_ADMIN_TAGS', 'EVERYONE');
    expect((await seen(user())).on).toContain('FF_ADMIN_SERVER');

    const get = (token: string) =>
      t.api().get('/rest/permissions').set('Authorization', token);
    expect((await get(user())).status).toBe(403);
    expect(
      (
        await t
          .api()
          .post('/rest/tags')
          .set('Authorization', user())
          .send({ name: 'x' })
      ).status,
    ).toBe(403);
  });

  it('a flag takes no right away either', async () => {
    await setAudience('FF_ADMIN_USERS', 'NOBODY');

    expect(
      (await t.api().get('/rest/users').set('Authorization', moderator(t)))
        .status,
    ).toBe(200);
  });

  it('the page that turns the flags cannot be hidden: nobody locks the admin out', async () => {
    expect((await setAudience('FF_ADMIN_PERMISSIONS', 'NOBODY')).status).toBe(
      400,
    );
    expect(await stored()).toEqual([]);
  });

  it('refuses a name that is not a flag and an audience out of the list', async () => {
    expect((await setAudience('games.edit', 'ADMIN')).status).toBe(400);
    expect((await setAudience(FLAG, 'GUEST')).status).toBe(400);
    expect((await setAudience(FLAG, undefined)).status).toBe(400);
  });

  it('only the admin sees and moves the audiences; the change is in the log', async () => {
    expect((await setAudience(FLAG, 'USER', editor(t))).status).toBe(403);
    expect(
      (
        await t
          .api()
          .get('/rest/features/audiences')
          .set('Authorization', editor(t))
      ).status,
    ).toBe(403);

    await setAudience(FLAG, 'USER');
    const log = await t
      .api()
      .get('/rest/audit')
      .set('Authorization', bearer(t));
    expect(JSON.stringify(log.body.data)).toContain('/rest/features/:key');
  });
});
