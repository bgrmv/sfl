import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers } from '../helpers/fixtures';
import { ADMIN_EMAIL, createTestApp, TestApp } from '../helpers/test-app';

// Access levels of users: only ADMIN lists accounts and changes their roles

/** The ids of users are UUIDs: a string has to be cast before a query. */
const uuid = (id: string) => new Types.UUID(id);

describe('API: roles of users', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const list = (token = bearer(t)) =>
    t.api().get('/rest/users').set('Authorization', token);
  /** One role per person (ADR 0030, S10.96); `null` leaves the level of a guest. */
  const setRole = (id: string, role: unknown, token = bearer(t)) =>
    t
      .api()
      .patch(`/rest/users/${id}/roles`)
      .set('Authorization', token)
      .send({ role });
  const userIdOf = async (email: string) =>
    String((await t.model('User').findOne({ email }))!._id);
  const rolesOf = async (id: string) => {
    const user = await t.model('User').findById(uuid(id)).populate('roles');
    return (user.roles as unknown as { name: string }[])
      .map(r => r.name)
      .sort();
  };

  async function newAccount() {
    const [player] = await createPlayers(t, 1);
    const row = await t.model('Player').findById(player.id);
    // The person has signed in: a role above USER needs it (S13.1)
    await t.model('User').updateOne(
      { _id: uuid(String(row.user)) },
      {
        identities: [
          {
            provider: 'google',
            sub: `roles-${player.id}`,
            linkedAt: new Date(),
          },
        ],
      },
    );
    return { player, userId: String(row.user) };
  }

  describe('the list', () => {
    it('shows the person, the address, the photo and the last sign-in, never the Google id', async () => {
      const { player, userId } = await newAccount();
      await t.model('User').updateOne(
        { _id: uuid(userId) },
        {
          email: 'secret.person@gmail.test',
          identities: [
            {
              provider: 'google',
              sub: 'sub-secret',
              picture: 'https://lh3.googleusercontent.com/a/p',
              linkedAt: new Date(),
              lastSignInAt: new Date('2026-12-01T10:00:00Z'),
            },
          ],
        },
      );

      const res = await list();

      expect(res.status).toBe(200);
      const row = res.body.data.find((u: { id: string }) => u.id === userId);
      expect(row).toMatchObject({
        name: 'Test',
        surname: 'Secret',
        nickname: player.nickname,
        hasGoogle: true,
        email: 'secret.person@gmail.test',
        picture: 'https://lh3.googleusercontent.com/a/p',
        lastSignInAt: '2026-12-01T10:00:00.000Z',
      });
      expect(Array.isArray(row.roles)).toBe(true);
      expect(JSON.stringify(res.body)).not.toContain('sub-secret');
    });

    it('is open to a moderator, who gives roles below his own, closed to a user', async () => {
      expect((await list(`Bearer ${t.moderatorToken}`)).status).toBe(200);
      expect((await list(`Bearer ${t.userToken}`)).status).toBe(403);
    });
  });

  describe('changing roles', () => {
    it('a moderator gives only roles below his own and cannot make himself an admin', async () => {
      const { userId } = await newAccount();
      const moderatorId = await userIdOf('moderator@sfl.test');

      expect(
        (await setRole(userId, 'USER', `Bearer ${t.moderatorToken}`)).status,
      ).toBe(200);
      expect(
        (await setRole(userId, 'MODERATOR', `Bearer ${t.moderatorToken}`))
          .status,
      ).toBe(400);
      expect(
        (await setRole(moderatorId, 'ADMIN', `Bearer ${t.moderatorToken}`))
          .status,
      ).toBe(400);
      expect(
        (await setRole(userId, 'USER', `Bearer ${t.userToken}`)).status,
      ).toBe(403);
      expect(await rolesOf(moderatorId)).toEqual(['MODERATOR']);
    });

    it('gives one role: it replaces the one the person had', async () => {
      const { userId } = await newAccount();

      const res = await setRole(userId, 'EDITOR');

      expect(res.status).toBe(200);
      expect(res.body.data.roles).toEqual(['EDITOR']);
      expect(await rolesOf(userId)).toEqual(['EDITOR']);
    });

    it('lets a person have no role: the level of a guest', async () => {
      const { userId } = await newAccount();

      const res = await setRole(userId, null);

      expect(res.status).toBe(200);
      expect(await rolesOf(userId)).toEqual([]);
    });

    it.each([
      ['a role that does not exist', 'SUPERUSER'],
      ['a service role', 'QA'],
      ['GUEST (it is not stored)', 'GUEST'],
      ['several roles', ['ADMIN', 'USER']],
    ])('rejects %s', async (_name, role) => {
      const { userId } = await newAccount();

      const res = await setRole(userId, role);

      expect(res.status).toBe(400);
    });

    it('answers 404 for an unknown user and 400 for a bad id', async () => {
      expect(
        (await setRole('b21439b9-87ff-4646-b9e1-780797c887e8', 'USER')).status,
      ).toBe(404);
      expect((await setRole('not-an-id', 'USER')).status).toBe(400);
    });

    it('does not let an admin take the admin role from himself', async () => {
      const adminId = await userIdOf(ADMIN_EMAIL);

      const res = await setRole(adminId, 'USER');

      expect(res.status).toBe(400);
      expect(await rolesOf(adminId)).toContain('ADMIN');
    });

    it('refuses, not drops, a role missing in the database (S8.24)', async () => {
      const { userId } = await newAccount();
      const roles = t.model('Role').collection;
      const moderator = await roles.findOne({ name: 'MODERATOR' });
      await roles.deleteOne({ name: 'MODERATOR' });
      try {
        const res = await setRole(userId, 'MODERATOR');

        expect(res.status).toBe(500);
        expect(JSON.stringify(res.body)).toContain('ensure-roles');
        expect(await rolesOf(userId)).not.toContain('USER');
      } finally {
        await roles.insertOne(moderator!);
      }
    });

    it('ends the sessions of the person: the new level works at once on the next refresh', async () => {
      const { userId } = await newAccount();
      const before =
        (await t.model('User').findById(uuid(userId)))!.tokenVersion ?? 0;

      await setRole(userId, 'MODERATOR');

      const after = (await t.model('User').findById(uuid(userId))).tokenVersion;
      expect(after).toBe(before + 1);
    });
  });
});
