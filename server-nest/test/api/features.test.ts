// Who sees a feature is kept in the database and changed only on the site (S8.29, S10.171, ADR 0038)
import { getModelToken } from '@nestjs/mongoose';
import { DEV_FEATURES, FEATURE_KEYS, formerFlagName } from '@sfl/schemas';
import type { FeatureAudienceRow } from '@sfl/schemas';
import type { Model } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { bearer, editor, moderator } from '../helpers/fixtures';
import { FeatureFlag } from '../../src/entities/features/feature-flag.schema';
import { FeaturesService } from '../../src/entities/features/features.service';
import { createTestApp, TestApp } from '../helpers/test-app';

const FLAG = 'FF_PUBLIC_PAGE_TAGS';

describe('API: feature flags by role', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());
  // Through the API: the server keeps a copy in memory
  beforeEach(async () => {
    await rows().deleteMany({});
    await restart();
  });

  const rows = () =>
    t.app.get<Model<FeatureFlag>>(getModelToken(FeatureFlag.name));
  const patch = (key: string, body: object, token = bearer(t)) =>
    t
      .api()
      .patch(`/rest/features/${key}`)
      .set('Authorization', token)
      .send(body);
  const setAudience = (key: string, audience: unknown, token = bearer(t)) =>
    patch(key, { enabled: true, audience }, token);
  const turnOff = (key: string) => patch(key, { enabled: false });
  const restart = () => t.app.get(FeaturesService).onApplicationBootstrap();
  const stored = async () =>
    (
      await t
        .api()
        .get('/rest/features/audiences')
        .set('Authorization', bearer(t))
    ).body.data as FeatureAudienceRow[];
  const flag = async (key: string) => (await stored()).find(r => r.key === key);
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
        enabled: DEV_FEATURES[key],
        audience: 'EVERYONE',
        changedAt: expect.any(String),
      })),
    );
    expect(await rows().countDocuments()).toBe(FEATURE_KEYS.length);

    const { on, off } = await seen();
    // The former names too: a tab opened before the release asks by them (S10.217)
    const names = (enabled: boolean) =>
      FEATURE_KEYS.filter(key => DEV_FEATURES[key] === enabled).flatMap(key =>
        [key, formerFlagName(key)].filter(Boolean),
      );
    expect(on).toEqual(names(true));
    expect(off).toEqual(names(false));
  });

  it('a start of the server adds only what is missing: the choice of the owner stays', async () => {
    await patch(FLAG, { enabled: false, audience: 'MODERATOR' });
    const before = await flag(FLAG);
    await rows().deleteOne({ _id: 'FF_PUBLIC_PAGE_GAMES' });
    await restart();

    expect(await flag(FLAG)).toEqual(before);
    expect(await rows().countDocuments()).toBe(FEATURE_KEYS.length);
    expect(await flag('FF_PUBLIC_PAGE_GAMES')).toMatchObject({ enabled: true });
  });

  it('a choice made before the switch stood apart is kept (S8.29)', async () => {
    const updatedAt = new Date('2026-12-25T07:00:00Z');
    await rows().deleteMany({});
    await rows().collection.insertMany([
      { _id: 'FF_PUBLIC_PAGE_GAMES', audience: 'NOBODY', updatedAt },
      { _id: FLAG, audience: 'ADMIN', updatedAt },
    ] as never[]);
    await restart();

    const changedAt = updatedAt.toISOString();
    expect(await flag('FF_PUBLIC_PAGE_GAMES')).toEqual({
      key: 'FF_PUBLIC_PAGE_GAMES',
      enabled: false,
      audience: 'EVERYONE',
      changedAt,
    });
    expect(await flag(FLAG)).toEqual({
      key: FLAG,
      enabled: true,
      audience: 'ADMIN',
      changedAt,
    });
  });

  describe('the names got the prefixes ADMIN and PUBLIC (S10.217)', () => {
    const FORMER = 'FF_PAGE_TAGS';
    const created = new Date('2026-12-25T07:00:00Z');
    const old = new Date('2026-12-26T07:00:00Z');
    const choice = { enabled: false, audience: 'EDITOR' as const };
    const before = () =>
      rows().create({
        _id: FORMER,
        ...choice,
        createdAt: created,
        changedAt: old,
      });

    it('the choice of the owner and its time go over to the new name', async () => {
      await rows().deleteMany({});
      await before();
      await restart();

      expect(await flag(FLAG)).toEqual({
        key: FLAG,
        ...choice,
        changedAt: old.toISOString(),
      });
      expect((await rows().findById(FLAG).lean())?.createdAt).toEqual(created);
      expect((await stored()).map(r => r.key)).not.toContain(FORMER);
    });

    it('the row of the former name stays and follows: a rollback finds the choice', async () => {
      await rows().deleteMany({});
      await before();
      await restart();
      await patch(FLAG, { enabled: true, audience: 'ADMIN' });

      expect(await rows().findById(FORMER).lean()).toMatchObject({
        enabled: true,
        audience: 'ADMIN',
      });
    });

    it('a later start does not take a new choice back; a choice made during a rollback wins', async () => {
      await rows().deleteMany({});
      await before();
      await restart();
      await patch(FLAG, { enabled: true });
      await restart();
      expect(await flag(FLAG)).toMatchObject({ enabled: true });

      await rows().updateOne(
        { _id: FORMER },
        { enabled: false, changedAt: new Date(Date.now() + 1000) },
      );
      await restart();
      expect(await flag(FLAG)).toMatchObject({ enabled: false });
    });

    it('a tab opened before the release reads and turns by the former name', async () => {
      expect((await patch(FORMER, { enabled: false })).body.data).toMatchObject(
        { key: FLAG, enabled: false },
      );
      const { off } = await seen(bearer(t));
      expect(off).toEqual(expect.arrayContaining([FLAG, FORMER]));
    });
  });

  it('the switch and the audience are apart: off and on again keeps who sees it', async () => {
    await setAudience(FLAG, 'MODERATOR');
    await turnOff(FLAG);
    expect((await seen(bearer(t))).off).toContain(FLAG);

    await patch(FLAG, { enabled: true });
    expect(await flag(FLAG)).toMatchObject({ audience: 'MODERATOR' });
    expect((await seen(moderator(t))).on).toContain(FLAG);
  });

  it('the time is of the last change; the same choice again does not move it', async () => {
    const old = new Date('2026-01-01T00:00:00Z');
    await rows().updateOne(
      { _id: FLAG },
      { enabled: true, audience: 'EVERYONE', changedAt: old },
    );
    await restart();

    expect((await setAudience(FLAG, 'EVERYONE')).body.data.changedAt).toBe(
      old.toISOString(),
    );
    const { changedAt } = (await turnOff(FLAG)).body.data;
    expect(Date.parse(changedAt)).toBeGreaterThan(old.getTime());
    expect(await flag(FLAG)).toMatchObject({ enabled: false, changedAt });
  });

  it('a flag that has left the site stays in the database unseen', async () => {
    await rows().create({
      _id: 'FF_OLD_BLOCK',
      enabled: true,
      audience: 'EVERYONE',
    });
    await restart();

    expect((await stored()).map(r => r.key)).not.toContain('FF_OLD_BLOCK');
    expect((await seen()).on).not.toContain('FF_OLD_BLOCK');
  });

  it('a flag opens step by step: the admin, the moderators, everyone', async () => {
    expect((await setAudience(FLAG, 'ADMIN')).body.data).toEqual({
      key: FLAG,
      enabled: true,
      audience: 'ADMIN',
      changedAt: expect.any(String),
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

    await turnOff(FLAG);
    expect((await seen(bearer(t))).off).toContain(FLAG);
  });

  it('the public answer does not name the audience and is not kept by a cache', async () => {
    await setAudience(FLAG, 'ADMIN');
    const res = await t.api().get('/rest/features');

    expect(JSON.stringify(res.body)).not.toContain('"ADMIN"');
    expect(res.headers['cache-control']).toBe('private, no-store');
  });

  it('a flag gives no right: the route behind the feature stays closed', async () => {
    await setAudience('FF_ADMIN_PAGE_SERVER', 'EVERYONE');
    await setAudience('FF_ADMIN_PAGE_TAGS', 'EVERYONE');
    expect((await seen(user())).on).toContain('FF_ADMIN_PAGE_SERVER');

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
    await turnOff('FF_ADMIN_PAGE_USERS');

    expect(
      (await t.api().get('/rest/users').set('Authorization', moderator(t)))
        .status,
    ).toBe(200);
  });

  it('the page that turns the flags cannot be hidden: nobody locks the admin out', async () => {
    expect((await turnOff('FF_ADMIN_PAGE_FEATURES')).status).toBe(400);
    expect((await seen(bearer(t))).on).toContain('FF_ADMIN_PAGE_FEATURES');
  });

  it('refuses a name that is not a flag and an audience out of the list', async () => {
    expect((await setAudience('games.edit', 'ADMIN')).status).toBe(400);
    expect((await setAudience(FLAG, 'GUEST')).status).toBe(400);
    expect((await patch(FLAG, {})).status).toBe(400);
    expect((await setAudience(FLAG, null)).status).toBe(400);
    expect((await setAudience(FLAG, 'NOBODY')).status).toBe(400);
    expect((await patch(FLAG, { enabled: 'yes' })).status).toBe(400);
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
