import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

// S10.93: an admin invites a person by the Google address (no player needed)
// and opens the card of an account: the own fields, Google, the linked player

const uuid = (id: string) => new Types.UUID(id);

describe('API: inviting a person and the card of an account (S10.93)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const invite = (body: object, token = bearer(t)) =>
    t.api().post('/rest/users').set('Authorization', token).send(body);
  const card = (id: string, token = bearer(t)) =>
    t.api().get(`/rest/users/${id}`).set('Authorization', token);
  const update = (id: string, body: object, token = bearer(t)) =>
    t.api().patch(`/rest/users/${id}`).set('Authorization', token).send(body);

  const person = (email: string, role = 'MODERATOR') => ({
    name: 'Mod',
    surname: 'Erator',
    email,
    role,
  });

  describe('invite', () => {
    it('creates an account with the role and the address, without a player', async () => {
      const res = await invite(person('  New.Mod@Gmail.test '));

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        name: 'Mod',
        surname: 'Erator',
        roles: ['MODERATOR'],
        hasGoogle: false,
        blocked: null,
      });
      const user = await t
        .model('User')
        .findById(uuid(res.body.data.id))
        .lean();
      expect(user?.email).toBe('new.mod@gmail.test');
      expect(
        await t.model('Player').exists({ user: uuid(res.body.data.id) }),
      ).toBeNull();
    });

    it('the invited person signs in under the address', async () => {
      const res = await invite(person('signs.in@gmail.test', 'USER'));

      const { accessToken } = await t.signIn('signs.in@gmail.test');

      const me = await t
        .api()
        .get('/rest/me')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(me.body.data).toMatchObject({
        id: res.body.data.id,
        roles: ['USER'],
      });
    });

    it('an address set for another person is a conflict', async () => {
      await invite(person('twice@gmail.test'));

      expect((await invite(person('twice@gmail.test'))).status).toBe(409);
    });

    it.each([
      ['no address', { name: 'A', surname: '', role: 'USER' }],
      ['a broken address', person('not-an-email')],
      ['a service role', person('qa@gmail.test', 'QA')],
      ['no name', { ...person('noname@gmail.test'), name: ' ' }],
    ])('rejects %s', async (_name, body) => {
      expect((await invite(body)).status).toBe(400);
    });

    it('is closed to a moderator and a user', async () => {
      expect(
        (
          await invite(
            person('m@gmail.test', 'USER'),
            `Bearer ${t.moderatorToken}`,
          )
        ).status,
      ).toBe(403);
      expect(
        (await invite(person('u@gmail.test', 'USER'), `Bearer ${t.userToken}`))
          .status,
      ).toBe(403);
    });
  });

  describe('the card', () => {
    async function playerAccount() {
      const [player] = await createPlayers(t, 1);
      const row = await t.model('Player').findById(player.id);
      await t.model('User').updateOne(
        { _id: row.user },
        {
          identities: [
            {
              provider: 'google',
              sub: `sub-${player.nickname}`,
              email: `${player.nickname}@gmail.test`,
              name: 'Google Name',
              linkedAt: new Date('2026-12-01T10:00:00Z'),
            },
          ],
        },
      );
      return { player, userId: String(row.user) };
    }

    it('shows the address, what Google said and the player, never the sub', async () => {
      const { player, userId } = await playerAccount();

      const res = await card(userId);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        id: userId,
        name: 'Test',
        player: {
          id: player.id,
          displayName: expect.stringMatching(/^Test Secret/),
        },
        identities: [{ provider: 'google', name: 'Google Name' }],
      });
      expect(JSON.stringify(res.body)).not.toContain('sub-');
    });

    it('changes the own fields and the address; an empty address takes it away', async () => {
      const { userId } = await playerAccount();

      const res = await update(userId, {
        name: 'Ann',
        surname: 'Lee',
        nickname: 'annie',
        email: 'Ann.Lee@Gmail.test',
      });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        name: 'Ann',
        surname: 'Lee',
        nickname: 'annie',
        email: 'ann.lee@gmail.test',
      });

      const cleared = await update(userId, {
        name: 'Ann',
        surname: 'Lee',
        nickname: null,
        email: null,
      });
      expect(cleared.body.data).toMatchObject({ nickname: null, email: null });
    });

    it('hides the surname at the request of the person; a card without a word about it keeps it (S10.168)', async () => {
      const { player, userId } = await playerAccount();
      const own = {
        name: 'Test',
        surname: 'Secret',
        nickname: player.nickname,
        email: `${player.nickname}@sfl.test`,
      };
      const seen = async () =>
        (await t.api().get(`/rest/players/${player.id}`)).body.data.displayName;

      const open = await update(userId, { ...own, surnameHidden: false });
      expect(open.body.data.surnameHidden).toBe(false);
      expect(await seen()).toMatch(/^Test Secret/);

      await update(userId, { ...own, surnameHidden: true });
      const kept = await update(userId, own);
      expect(kept.body.data.surnameHidden).toBe(true);
      expect(await seen()).toMatch(/^Test S\./);
    });

    it('hides the nickname at the request of the person, and the list of accounts says so (S10.218)', async () => {
      const { player, userId } = await playerAccount();
      const own = {
        name: 'Test',
        surname: 'Secret',
        nickname: player.nickname,
        email: `${player.nickname}@sfl.test`,
      };
      const row = async () =>
        (
          await t.api().get('/rest/users').set('Authorization', bearer(t))
        ).body.data.find((u: { id: string }) => u.id === userId);

      expect(await row()).toMatchObject({ nicknameHidden: false });
      const hidden = await update(userId, { ...own, nicknameHidden: true });
      expect(hidden.body.data.nicknameHidden).toBe(true);
      const kept = await update(userId, own);
      expect(kept.body.data.nicknameHidden).toBe(true);
      expect(await row()).toMatchObject({
        nickname: player.nickname,
        nicknameHidden: true,
      });
    });

    it('a taken address is a conflict', async () => {
      await invite(person('taken@gmail.test'));
      const { userId } = await playerAccount();

      const res = await update(userId, {
        name: 'X',
        surname: '',
        nickname: null,
        email: 'taken@gmail.test',
      });

      expect(res.status).toBe(409);
    });

    it('answers 404 for an unknown user and 400 for a broken id', async () => {
      const unknown = 'b21439b9-87ff-4646-b9e1-780797c887e8';
      expect((await card(unknown)).status).toBe(404);
      expect((await card('not-an-id')).status).toBe(400);
      expect(
        (
          await update(unknown, {
            name: 'X',
            surname: '',
            nickname: null,
            email: null,
          })
        ).status,
      ).toBe(404);
    });

    it('a moderator reads it but does not change it, a user does neither', async () => {
      const { userId } = await playerAccount();
      expect((await card(userId, `Bearer ${t.moderatorToken}`)).status).toBe(
        200,
      );
      expect(
        (
          await update(
            userId,
            { name: 'Mod', surname: '', nickname: null, email: null },
            `Bearer ${t.moderatorToken}`,
          )
        ).status,
      ).toBe(403);
      expect((await card(userId, `Bearer ${t.userToken}`)).status).toBe(403);
    });
  });
});
