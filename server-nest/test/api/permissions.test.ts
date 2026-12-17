// Thresholds of the actions live in the database and move without a release (S8.28, ADR 0030)
import { PERMISSION_KEYS, PERMISSIONS } from '@sfl/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  editor,
  gameBody,
  moderator,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: permissions of the roles', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const setMin = (key: string, min: unknown, token = bearer(t)) =>
    t
      .api()
      .patch(`/rest/permissions/${key}`)
      .set('Authorization', token)
      .send({ min });
  const mine = async (token: string) =>
    (await t.api().get('/rest/me/permissions').set('Authorization', token)).body
      .data.keys as string[];
  const newGame = async (token: string, number: number) => {
    const players = await createPlayers(t, 2);
    return t
      .api()
      .post('/rest/games')
      .set('Authorization', token)
      .send(
        gameBody(
          players.map(p => p.id),
          { number, status: 'draft' },
        ),
      );
  };

  it('lists every action of the catalog with the threshold in force and the default', async () => {
    const res = await t
      .api()
      .get('/rest/permissions')
      .set('Authorization', bearer(t));

    expect(res.status).toBe(200);
    expect(res.body.data.map((p: { key: string }) => p.key).sort()).toEqual(
      [...PERMISSION_KEYS].sort(),
    );
    expect(
      res.body.data.find((p: { key: string }) => p.key === 'games.edit'),
    ).toMatchObject({
      label: PERMISSIONS['games.edit'].label,
      min: 'EDITOR',
      default: 'EDITOR',
      fixed: false,
    });
  });

  it('each person gets the actions open to the role: the ladder of the defaults', async () => {
    const editorKeys = await mine(editor(t));
    expect(editorKeys).toContain('games.edit');
    expect(editorKeys).toContain('games.confirm');
    expect(editorKeys).not.toContain('players.delete');

    const moderatorKeys = await mine(moderator(t));
    expect(moderatorKeys).toContain('games.confirm');
    expect(moderatorKeys).not.toContain('games.edit');

    expect(await mine(`Bearer ${t.userToken}`)).toEqual([]);
    expect(await mine(bearer(t))).toEqual(
      expect.arrayContaining([...PERMISSION_KEYS]),
    );
  });

  it('a raised threshold closes the route at once, the default opens it again', async () => {
    expect((await newGame(editor(t), 21)).status).toBe(201);

    const raised = await setMin('games.edit', 'ADMIN');
    expect(raised.status).toBe(200);
    expect(raised.body.data).toMatchObject({ key: 'games.edit', min: 'ADMIN' });
    expect((await newGame(editor(t), 22)).status).toBe(403);
    expect(await mine(editor(t))).not.toContain('games.edit');

    await setMin('games.edit', 'EDITOR');
    expect((await newGame(editor(t), 23)).status).toBe(201);
  });

  it('a lowered threshold opens the route to a lower role', async () => {
    const res = await setMin('audit.read', 'MODERATOR');
    expect(res.status).toBe(200);
    try {
      expect(
        (await t.api().get('/rest/audit').set('Authorization', moderator(t)))
          .status,
      ).toBe(200);
    } finally {
      await setMin('audit.read', 'ADMIN');
    }
  });

  it('the actions fixed at ADMIN do not move: nobody locks the admin out', async () => {
    const res = await setMin('permissions.manage', 'EDITOR');

    expect(res.status).toBe(400);
    expect(
      (
        await t.api().get('/rest/permissions').set('Authorization', bearer(t))
      ).body.data.find((p: { key: string }) => p.key === 'permissions.manage'),
    ).toMatchObject({ min: 'ADMIN', fixed: true });
  });

  it('answers 404 for an unknown action and 400 for a role out of the ladder', async () => {
    expect((await setMin('games.fly', 'EDITOR')).status).toBe(404);
    expect((await setMin('games.edit', 'GUEST')).status).toBe(400);
  });

  it('the page of permissions is for the admin only', async () => {
    expect(
      (await t.api().get('/rest/permissions').set('Authorization', editor(t)))
        .status,
    ).toBe(403);
    expect((await setMin('games.edit', 'USER', editor(t))).status).toBe(403);
  });
});

describe('API: POST /migrations/ensure-permissions', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const run = async (body: object = {}) =>
    (
      await t
        .api()
        .post('/rest/migrations/ensure-permissions')
        .set('Authorization', bearer(t))
        .send(body)
    ).body.data as { applied: boolean; missing: string[]; created: string[] };

  it('a dry run names the missing actions and writes nothing', async () => {
    const report = await run();

    expect(report.applied).toBe(false);
    expect(report.missing.sort()).toEqual([...PERMISSION_KEYS].sort());
    expect(await t.model('Permission').countDocuments()).toBe(0);
  });

  it('apply writes the defaults and keeps a threshold set by the owner', async () => {
    await t
      .api()
      .patch('/rest/permissions/teams.edit')
      .set('Authorization', bearer(t))
      .send({ min: 'ADMIN' });

    const report = await run({ apply: true });

    expect(report.created).not.toContain('teams.edit');
    expect(report.created).toContain('games.edit');
    expect(
      await t
        .model('Permission')
        .findById('teams.edit')
        .lean<{ min: string }>(),
    ).toMatchObject({ min: 'ADMIN' });
    expect((await run({ apply: true })).created).toEqual([]);
  });
});
