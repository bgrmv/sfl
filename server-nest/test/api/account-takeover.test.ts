// S13.1: every way to an account through its player checks the rank of the
// owner. Nobody below ADMIN takes over, merges or erases the account of a
// person who is not below him; the account stays exactly as it was.
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers, editor } from '../helpers/fixtures';
import { CLIENT_URL, GOOGLE_ENV, stubGoogle } from '../helpers/google-stub';
import {
  ADMIN_EMAIL,
  createTestApp,
  EDITOR_EMAIL,
  TestApp,
} from '../helpers/test-app';

type RoleName = 'USER' | 'MODERATOR' | 'EDITOR' | 'ADMIN';

describe('API: an account is not taken over through its player (S13.1)', () => {
  let t: TestApp;
  let google: ReturnType<typeof stubGoogle>;
  let editorId: string;

  beforeAll(async () => {
    t = await createTestApp(GOOGLE_ENV);
    google = stubGoogle();
    editorId = String(
      (await t.model('User').findOne({ email: EDITOR_EMAIL }).lean())._id,
    );
  });
  afterAll(async () => {
    google.restore();
    await t.close();
  });

  const roleId = async (name: RoleName) =>
    (await t.model('Role').findOne({ name }).lean())._id;
  const stored = (id: string) =>
    t.model('User').collection.findOne({ _id: new Types.UUID(id) });
  const change = (id: string, update: object) =>
    t.model('User').collection.updateOne({ _id: new Types.UUID(id) }, update);
  const send = (
    method: 'post' | 'patch' | 'delete',
    path: string,
    body: object = {},
    auth = editor(t),
  ) => t.api()[method](`/rest${path}`).set('Authorization', auth).send(body);

  let n = 0;
  const account = () => {
    n += 1;
    return { sub: `takeover-sub-${n}`, email: `takeover-${n}@gmail.test` };
  };

  /** A player whose account has the role and no Google account. */
  async function playerOf(role: RoleName) {
    const [player] = await createPlayers(t, 1);
    const { user } = await t.model('Player').findById(player.id).lean();
    const userId = String(user);
    await change(userId, { $set: { roles: [await roleId(role)] } });
    return { id: player.id, userId };
  }

  /** A person who signs in with Google and has no player. */
  async function person(role: RoleName = 'USER', fields: object = {}) {
    const who = account();
    const _id = new Types.UUID();
    await t.model('User').collection.insertOne({
      _id,
      name: 'Fan',
      surname: 'Person',
      email: who.email,
      roles: [await roleId(role)],
      tokenVersion: 0,
      identities: [{ provider: 'google', ...who, linkedAt: new Date() }],
      ...fields,
    });
    return { id: String(_id), ...who };
  }

  const claimOf = async (userId: string, playerId: string) =>
    String(
      (
        await t.model('PlayerClaim').create({
          userId,
          playerId: new Types.ObjectId(playerId),
        })
      )._id,
    );
  const claimStatus = async (id: string) =>
    (await t.model('PlayerClaim').findById(id).lean()).status;

  describe('a link of invitation', () => {
    it.each(['EDITOR', 'ADMIN'] as const)(
      'an editor makes no link to the account of an %s',
      async role => {
        const target = await playerOf(role);

        const res = await send('post', '/auth/invitations', {
          playerId: target.id,
        });

        expect(res.status).toBe(403);
        expect(
          await t
            .model('Invitation')
            .countDocuments({ playerId: new Types.ObjectId(target.id) }),
        ).toBe(0);
      },
    );

    it('an editor makes no link to the own player: the own account is not below', async () => {
      const player = await t.model('Player').create({
        nickname: 'own-player-of-editor',
        user: new Types.UUID(editorId),
      });

      const res = await send('post', '/auth/invitations', {
        playerId: String(player._id),
      });
      await t.model('Player').deleteOne({ _id: player._id });

      expect(res.status).toBe(403);
    });

    it('a link of an editor does not connect a person who got a higher role since', async () => {
      const target = await playerOf('USER');
      const link = await send('post', '/auth/invitations', {
        playerId: target.id,
      });
      expect(link.status).toBe(201);
      await change(target.userId, {
        $set: { roles: [await roleId('MODERATOR')] },
      });
      const before = await stored(target.userId);

      const res = await google.signInWith(t, account(), link.body.data.token);

      expect(res.headers.location).toBe(`${CLIENT_URL}/connect/failed`);
      expect(await stored(target.userId)).toEqual(before);
      expect(
        (await t.model('Invitation').findById(link.body.data.id).lean()).status,
      ).toBe('active');
    });

    it('a link of an admin who is an admin no more, or is blocked, does not either', async () => {
      for (const fall of [
        { $set: { roles: [await roleId('EDITOR')] } },
        { $set: { blockedAt: new Date() } },
      ]) {
        const maker = await person('ADMIN');
        const target = await playerOf('ADMIN');
        const { accessToken } = await t.signIn(maker.email);
        const link = await send(
          'post',
          '/auth/invitations',
          { playerId: target.id },
          `Bearer ${accessToken}`,
        );
        expect(link.status).toBe(201);
        await change(maker.id, fall);
        const before = await stored(target.userId);

        const res = await google.signInWith(t, account(), link.body.data.token);

        expect(res.headers.location).toBe(`${CLIENT_URL}/connect/failed`);
        expect(await stored(target.userId)).toEqual(before);
      }
    });

    it('a link of an editor connects a USER, a link of an admin connects an ADMIN', async () => {
      for (const [role, auth] of [
        ['USER', editor(t)],
        ['ADMIN', bearer(t)],
      ] as const) {
        const target = await playerOf(role);
        const link = await send(
          'post',
          '/auth/invitations',
          { playerId: target.id },
          auth,
        );
        const who = account();

        const res = await google.signInWith(t, who, link.body.data.token);

        expect(res.headers.location).toBe(`${CLIENT_URL}/connected`);
        expect((await stored(target.userId))!.identities[0].sub).toBe(who.sub);
      }
    });
  });

  describe('a person linked to a player without a claim', () => {
    it('an editor does not become the account of an admin', async () => {
      const target = await playerOf('ADMIN');
      const before = await stored(target.userId);

      const res = await send('post', `/users/${editorId}/player`, {
        playerId: target.id,
      });

      expect(res.status).toBe(403);
      expect(await stored(target.userId)).toEqual(before);
      expect(await stored(editorId)).not.toBeNull();
    });

    it('an editor does not link himself even to a player of a USER', async () => {
      const target = await playerOf('USER');

      const res = await send('post', `/users/${editorId}/player`, {
        playerId: target.id,
      });

      expect(res.status).toBe(403);
      expect(await stored(editorId)).not.toBeNull();
    });

    it('an editor does not pour another person into the account of an admin', async () => {
      const helper = await person();
      const target = await playerOf('ADMIN');
      const before = await stored(target.userId);

      const res = await send('post', `/users/${helper.id}/player`, {
        playerId: target.id,
      });

      expect(res.status).toBe(403);
      expect(await stored(target.userId)).toEqual(before);
      expect(await stored(helper.id)).not.toBeNull();
    });

    it('an editor does not dissolve the account of an admin in a player', async () => {
      const admin = await person('ADMIN');
      const target = await playerOf('USER');
      const before = await stored(target.userId);

      const res = await send('post', `/users/${admin.id}/player`, {
        playerId: target.id,
      });

      expect(res.status).toBe(403);
      expect(await stored(admin.id)).not.toBeNull();
      expect(await stored(target.userId)).toEqual(before);
    });

    it('a blocked person is not let in again by a merge', async () => {
      const blocked = await person('USER', { blockedAt: new Date() });
      const target = await playerOf('USER');
      const before = await stored(target.userId);

      for (const auth of [editor(t), bearer(t)]) {
        const res = await send(
          'post',
          `/users/${blocked.id}/player`,
          { playerId: target.id },
          auth,
        );
        expect(res.status).toBe(409);
      }
      expect((await stored(blocked.id))!.blockedAt).toBeTruthy();
      expect(await stored(target.userId)).toEqual(before);
    });

    it('nobody carries a role above USER into another account, not even by an admin', async () => {
      const staff = await person('MODERATOR');
      const target = await playerOf('USER');
      const before = await stored(target.userId);

      for (const auth of [editor(t), bearer(t)]) {
        const res = await send(
          'post',
          `/users/${staff.id}/player`,
          { playerId: target.id },
          auth,
        );
        expect(res.status).toBe(409);
      }
      expect(await stored(staff.id)).not.toBeNull();
      expect(await stored(target.userId)).toEqual(before);
    });

    it('an admin links a USER to the player of an ADMIN: the roles of the player stay, old sessions end', async () => {
      const someone = await person();
      const target = await playerOf('ADMIN');
      const before = await stored(target.userId);

      const res = await send(
        'post',
        `/users/${someone.id}/player`,
        { playerId: target.id },
        bearer(t),
      );

      expect(res.status).toBe(200);
      const after = await stored(target.userId);
      expect(after!.roles).toEqual(before!.roles);
      expect(after!.tokenVersion).toBe((before!.tokenVersion ?? 0) + 1);
      expect(after!.identities[0].sub).toBe(someone.sub);
    });
  });

  describe('a claim', () => {
    it('an editor does not approve a claim on the player of an admin', async () => {
      const helper = await person();
      const target = await playerOf('ADMIN');
      const before = await stored(target.userId);
      const claim = await claimOf(helper.id, target.id);

      const res = await send('post', `/claims/${claim}/approve`);

      expect(res.status).toBe(403);
      expect(await claimStatus(claim)).toBe('pending');
      expect(await stored(target.userId)).toEqual(before);
      expect(await stored(helper.id)).not.toBeNull();
    });

    it.each(['EDITOR', 'ADMIN'] as const)(
      'an %s does not approve the own claim',
      async role => {
        const me = await person(role);
        const { accessToken } = await t.signIn(me.email);
        const target = await playerOf('USER');
        const before = await stored(target.userId);
        const claim = await claimOf(me.id, target.id);

        const res = await send(
          'post',
          `/claims/${claim}/approve`,
          {},
          `Bearer ${accessToken}`,
        );

        expect(res.status).toBe(403);
        expect(await claimStatus(claim)).toBe('pending');
        expect(await stored(me.id)).not.toBeNull();
        expect(await stored(target.userId)).toEqual(before);
      },
    );
  });

  describe('the card of a player', () => {
    it.each(['EDITOR', 'ADMIN'] as const)(
      'an editor does not put an address on the account of an %s and sign in as him',
      async role => {
        const target = await playerOf(role);
        const before = await stored(target.userId);
        const who = account();

        const res = await send('patch', `/players/${target.id}`, {
          user: { email: who.email },
        });
        const signIn = await google.signInWith(t, who);

        expect(res.status).toBe(403);
        expect(signIn.headers.location).toBe(`${CLIENT_URL}/connect/failed`);
        expect(await stored(target.userId)).toEqual(before);
      },
    );

    it('an editor does not change the name, the nickname or the photo of an admin', async () => {
      const target = await playerOf('ADMIN');
      const before = await stored(target.userId);

      for (const body of [
        { user: { name: 'Other' } },
        { user: { avatar: 'other.png' } },
        { user: { email: null } },
        { nickname: 'other-nickname' },
      ]) {
        const res = await send('patch', `/players/${target.id}`, body);
        expect(res.status).toBe(403);
      }
      expect(await stored(target.userId)).toEqual(before);
      expect(
        (await t.model('Player').findById(target.id).lean()).nickname,
      ).not.toBe('other-nickname');
    });

    it('an editor saves the football fields of an admin when the person stays as he was', async () => {
      const target = await playerOf('ADMIN');
      const before = await stored(target.userId);
      const { nickname } = await t.model('Player').findById(target.id).lean();

      // The form sends the whole card
      const res = await send('patch', `/players/${target.id}`, {
        nickname,
        number: 77,
        user: {
          name: before!.name,
          surname: before!.surname,
          email: before!.email,
          birthDate: null,
          country: null,
        },
      });

      expect(res.status).toBe(200);
      expect((await t.model('Player').findById(target.id).lean()).number).toBe(
        77,
      );
      expect(await stored(target.userId)).toEqual(before);
    });

    it('the nickname the player already has is no change for an account that has none yet', async () => {
      const target = await playerOf('ADMIN');
      await change(target.userId, { $unset: { nickname: '' } });
      const { nickname } = await t.model('Player').findById(target.id).lean();

      const res = await send('patch', `/players/${target.id}`, {
        nickname,
        number: 78,
      });

      expect(res.status).toBe(200);
    });

    it('nobody changes the own address through the own player', async () => {
      const me = await person('EDITOR');
      const player = await t.model('Player').create({
        nickname: 'own-player',
        user: new Types.UUID(me.id),
      });
      const auth = `Bearer ${(await t.signIn(me.email)).accessToken}`;
      const path = `/players/${String(player._id)}`;

      const email = await send(
        'patch',
        path,
        { user: { email: 'mine-now@gmail.test' } },
        auth,
      );
      const name = await send('patch', path, { user: { name: 'Me' } }, auth);

      expect(email.status).toBe(400);
      expect(name.status).toBe(200);
      expect(await stored(me.id)).toMatchObject({
        email: me.email,
        name: 'Me',
      });
    });
  });

  describe('a role above USER', () => {
    const raise = (id: string, role: RoleName) =>
      send('patch', `/users/${id}/roles`, { role }, bearer(t));

    it('is not given over an address nobody has signed in with yet', async () => {
      const target = await playerOf('USER');
      const who = account();
      const set = await send('patch', `/players/${target.id}`, {
        user: { email: who.email },
      });
      expect(set.status).toBe(200);
      const before = await stored(target.userId);

      for (const role of ['MODERATOR', 'EDITOR', 'ADMIN'] as const) {
        expect((await raise(target.userId, role)).status).toBe(409);
      }

      expect(await stored(target.userId)).toEqual(before);
    });

    it('is given once the address is taken away, or the person has signed in', async () => {
      const cleared = await playerOf('USER');
      await change(cleared.userId, { $unset: { email: '' } });
      const signedIn = await person();

      expect((await raise(cleared.userId, 'ADMIN')).status).toBe(200);
      expect((await raise(signedIn.id, 'EDITOR')).status).toBe(200);
    });

    it('is lowered whatever the address is', async () => {
      const target = await playerOf('EDITOR');

      expect((await raise(target.userId, 'MODERATOR')).status).toBe(200);
      expect((await raise(target.userId, 'USER')).status).toBe(200);
    });
  });

  describe('the last admin', () => {
    it('does not erase or delete the own account through the own player', async () => {
      const adminRole = await roleId('ADMIN');
      const admin = await t
        .model('User')
        .findOne({ email: ADMIN_EMAIL })
        .lean();
      const adminId = String(admin._id);
      const player = await t
        .model('Player')
        .create({ nickname: 'player-of-the-admin', user: admin._id });
      const path = `/players/${String(player._id)}`;
      // A blocked admin does not count: he cannot sign in
      await person('ADMIN', { blockedAt: new Date() });
      const others = await t
        .model('User')
        .find({
          roles: adminRole,
          _id: { $ne: admin._id },
          blockedAt: { $exists: false },
        })
        .lean();
      const ids = others.map((u: { _id: unknown }) => u._id);
      await t
        .model('User')
        .updateMany({ _id: { $in: ids } }, { $set: { roles: [] } });
      const before = await stored(adminId);

      const erased = await send('post', `${path}/anonymize`, {}, bearer(t));
      const deleted = await send('delete', path, {}, bearer(t));

      expect(erased.status).toBe(400);
      expect(deleted.status).toBe(400);
      expect(await stored(adminId)).toEqual(before);
      expect(await t.model('Player').exists({ _id: player._id })).toBeTruthy();
    });
  });

  describe('with the threshold of players.delete lowered to EDITOR', () => {
    const threshold = (min: RoleName) =>
      send('patch', '/permissions/players.delete', { min }, bearer(t));

    beforeAll(async () => {
      expect((await threshold('EDITOR')).status).toBe(200);
    });
    afterAll(() => threshold('ADMIN'));

    it('an editor does not erase or delete the account of an admin', async () => {
      const target = await playerOf('ADMIN');
      const before = await stored(target.userId);
      const player = await t.model('Player').findById(target.id).lean();

      const erased = await send('post', `/players/${target.id}/anonymize`);
      const deleted = await send('delete', `/players/${target.id}`);

      expect(erased.status).toBe(403);
      expect(deleted.status).toBe(403);
      expect(await stored(target.userId)).toEqual(before);
      expect(await t.model('Player').findById(target.id).lean()).toEqual(
        player,
      );
    });

    it('an editor erases and deletes the account of a USER', async () => {
      const target = await playerOf('USER');

      const erased = await send('post', `/players/${target.id}/anonymize`);
      const deleted = await send('delete', `/players/${target.id}`);

      expect([200, 201]).toContain(erased.status);
      expect(deleted.status).toBe(200);
      expect(await stored(target.userId)).toBeNull();
    });
  });
});
