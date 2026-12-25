// Who sees a feature is kept in the database and changed only on the site (S8.29, S10.171, ADR 0038)
import { getModelToken } from '@nestjs/mongoose';
import { DEV_FEATURES, FEATURE_KEYS, startAudience } from '@sfl/schemas';
import type { Model } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { bearer, editor, moderator } from '../helpers/fixtures';
import { FeatureFlag } from '../../src/entities/features/feature-flag.schema';
import { FeaturesService } from '../../src/entities/features/features.service';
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
    await rows().deleteMany({});
    await t.app.get(FeaturesService).onApplicationBootstrap();
  });

  const rows = () =>
    t.app.get<Model<FeatureFlag>>(getModelToken(FeatureFlag.name));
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

  it('every flag of the catalog is in the database, as the release has it', async () => {
    expect(await stored()).toEqual(
      FEATURE_KEYS.map(key => ({
        key,
        audience: startAudience(DEV_FEATURES[key]),
      })),
    );
    expect(await rows().countDocuments()).toBe(FEATURE_KEYS.length);

    const { on, off } = await seen();
    expect(on).toEqual(FEATURE_KEYS.filter(key => DEV_FEATURES[key]));
    expect(off).toEqual(FEATURE_KEYS.filter(key => !DEV_FEATURES[key]));
  });

  it('a start of the server adds only what is missing: the choice of the owner stays', async () => {
    await setAudience(FLAG, 'NOBODY');
    await rows().deleteOne({ _id: 'FF_PAGE_GAMES' });
    await t.app.get(FeaturesService).onApplicationBootstrap();

    const audience = async (key: string) =>
      (await stored()).find(r => r.key === key)?.audience;
    expect(await audience(FLAG)).toBe('NOBODY');
    expect(await rows().countDocuments()).toBe(FEATURE_KEYS.length);
    expect(await audience('FF_PAGE_GAMES')).toBe('EVERYONE');
  });

  it('a flag that has left the site stays in the database unseen', async () => {
    await rows().create({ _id: 'FF_OLD_BLOCK', audience: 'EVERYONE' });
    await t.app.get(FeaturesService).onApplicationBootstrap();

    expect((await stored()).map(r => r.key)).not.toContain('FF_OLD_BLOCK');
    expect((await seen()).on).not.toContain('FF_OLD_BLOCK');
  });

  it('a flag opens step by step: the admin, the moderators, everyone', async () => {
    expect((await setAudience(FLAG, 'ADMIN')).body.data).toEqual({
      key: FLAG,
      audience: 'ADMIN',
    });
    expect((await seen(bearer(t))).on).toContain(FLAG);
    expect((await seen(editor(t))).off).toContain(FLAG);

    await setAudience(FLAG, 'MODERATOR');
    expect((await seen(editor(t))).on).toContain(FLAG);
    expect((await seen(moderator(t))).on).toContain(FLAG);
    expect((await seen(user())).off).toContain(FLAG);

    await setAudience(FLAG, 'USER');
    expect((await seen(user())).on).toContain(FLAG);
    expect((await seen()).off).toContain(FLAG);

    await setAudience(FLAG, 'EVERYONE');
    expect((await seen()).on).toContain(FLAG);

    await setAudience(FLAG, 'NOBODY');
    expect((await seen(bearer(t))).off).toContain(FLAG);
  });

  it('the public answer does not name the audience and is not kept by a cache', async () => {
    await setAudience(FLAG, 'ADMIN');
    const res = await t.api().get('/rest/features');

    expect(JSON.stringify(res.body)).not.toContain('"ADMIN"');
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
    expect((await seen(bearer(t))).on).toContain('FF_ADMIN_PERMISSIONS');
  });

  it('refuses a name that is not a flag and an audience out of the list', async () => {
    expect((await setAudience('games.edit', 'ADMIN')).status).toBe(400);
    expect((await setAudience(FLAG, 'GUEST')).status).toBe(400);
    expect((await setAudience(FLAG, undefined)).status).toBe(400);
    expect((await setAudience(FLAG, null)).status).toBe(400);
    expect((await setAudience('FF_NO_SUCH_FLAG', 'ADMIN')).status).toBe(400);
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
