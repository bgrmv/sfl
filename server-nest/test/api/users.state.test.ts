import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  editor,
  gameBody,
  lockGame,
  postGame,
} from '../helpers/fixtures';
import { ADMIN_EMAIL, createTestApp, TestApp } from '../helpers/test-app';

// S8.32: nobody is deleted from the league. An account is active, blocked,
// archived or deceased; the games and the statistics keep the person.

const uuid = (id: string) => new Types.UUID(id);

describe('API: the states of an account instead of deletion (S8.32)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const send = (
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    body?: object,
    token: string | null = bearer(t),
  ) => {
    const req = t.api()[method](`/rest${path}`);
    if (token) req.set('Authorization', token);
    return body ? req.send(body) : req;
  };
  const setState = (id: string, state: string, token?: string) =>
    send('put', `/users/${id}/state`, { state }, token);
  const stored = (id: string) => t.model('User').findById(uuid(id)).lean();

  let n = 0;
  /** A player whose person has an address to sign in with. */
  async function person() {
    const [player] = await createPlayers(t, 1);
    const row = await t.model('Player').findById(player.id);
    const userId = String(row.user);
    const email = `state-${++n}@gmail.test`;
    await t
      .model('User')
      .updateOne({ _id: uuid(userId) }, { email, name: 'Ann', surname: 'Oak' });
    return { ...player, playerId: player.id as string, userId, email };
  }

  describe('setting a state', () => {
    it.each(['archived', 'deceased'])(
      '%s: a moderator is told of nothing more, what waited is dropped (S10.159)',
      async state => {
        const { userId } = await person();
        const role = await t.model('Role').findOne({ name: 'MODERATOR' });
        await t
          .model('User')
          .updateOne({ _id: uuid(userId) }, { roles: [role._id] });
        const waiting = () =>
          t.model('Notification').countDocuments({ accountId: userId });
        const toReview = async () => {
          const players = await createPlayers(t, 2);
          const draft = await send(
            'post',
            '/games',
            gameBody([players[0].id, players[1].id], {
              number: 40 + ++n,
              status: 'draft',
            }),
            editor(t),
          );
          expect(draft.status, JSON.stringify(draft.body)).toBe(201);
          const res = await send(
            'post',
            `/games/${draft.body.data.id}/confirm`,
            undefined,
            editor(t),
          );
          expect(res.status, JSON.stringify(res.body)).toBe(201);
        };

        await toReview();
        expect(await waiting()).toBe(1);

        await setState(userId, state);
        expect(await waiting()).toBe(0);
        await toReview();
        expect(await waiting()).toBe(0);
      },
    );

    it.each(['archived', 'deceased'])(
      '%s: the sessions end, nobody signs in; active lets in again',
      async state => {
        const { userId, email } = await person();
        const session = await t.signIn(email);

        const res = await setState(userId, state);

        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ id: userId, state });
        expect(await t.model('Session').countDocuments({ userId })).toBe(0);
        const live = await send(
          'get',
          '/auth/whoami',
          undefined,
          `Bearer ${session.accessToken}`,
        );
        expect(live.status).toBe(401);
        await expect(t.signIn(email)).rejects.toThrow(/closed/i);

        const back = await setState(userId, 'active');
        expect(back.body.data.state).toBe('active');
        await expect(t.signIn(email)).resolves.toHaveProperty('accessToken');
      },
    );

    it('one state replaces the other, a repeat keeps the date', async () => {
      const { userId } = await person();
      await setState(userId, 'archived');
      const first = (await stored(userId)).archivedAt;
      await setState(userId, 'archived');
      expect((await stored(userId)).archivedAt).toEqual(first);

      await setState(userId, 'deceased');
      const user = await stored(userId);
      expect(user.deceasedAt).toBeInstanceOf(Date);
      expect(user).not.toHaveProperty('archivedAt');
    });

    it('a block stays under the state and is back with "active"', async () => {
      const { userId, email } = await person();
      await send('post', `/users/${userId}/block`, { reason: 'spam' });
      await setState(userId, 'archived');
      const back = await setState(userId, 'active');
      expect(back.body.data).toMatchObject({
        state: 'blocked',
        blocked: { reason: 'spam' },
      });
      await expect(t.signIn(email)).rejects.toThrow(/blocked/i);
    });

    it('only an admin sets and takes away a state, and not the own one', async () => {
      const { userId, email } = await person();
      const role = await t.model('Role').findOne({ name: 'EDITOR' }).lean();
      const editor = await person();
      await t
        .model('User')
        .updateOne({ _id: uuid(editor.userId) }, { roles: [role._id] });
      const { accessToken } = await t.signIn(editor.email);
      const token = `Bearer ${accessToken}`;
      expect((await setState(userId, 'deceased', token)).status).toBe(403);
      await setState(userId, 'deceased');
      expect((await setState(userId, 'active', token)).status).toBe(403);
      await expect(t.signIn(email)).rejects.toThrow(/closed/i);

      const admin = await t.model('User').findOne({ email: ADMIN_EMAIL });
      expect((await setState(String(admin._id), 'archived')).status).toBe(400);
    });

    it('400 for a wrong state or id, 404 for nobody', async () => {
      const { userId } = await person();
      expect((await setState(userId, 'blocked')).status).toBe(400);
      expect((await setState('nope', 'archived')).status).toBe(400);
      expect(
        (await setState('11111111-1111-4111-8111-111111111111', 'archived'))
          .status,
      ).toBe(404);
    });

    it('an archived admin does not count as the admin who stays', async () => {
      const role = await t.model('Role').findOne({ name: 'ADMIN' }).lean();
      const other = await person();
      await t
        .model('User')
        .updateOne({ _id: uuid(other.userId) }, { roles: [role._id] });
      const { accessToken } = await t.signIn(other.email);
      const admin = await t.model('User').findOne({ email: ADMIN_EMAIL });
      // Past the service: the second one still holds a live token
      await t
        .model('User')
        .updateOne({ _id: uuid(other.userId) }, { roles: [] });

      const res = await setState(
        String(admin._id),
        'archived',
        `Bearer ${accessToken}`,
      );
      expect(res.status).toBe(400);
      expect(await stored(String(admin._id))).not.toHaveProperty('archivedAt');

      // Two admins, one archived: the other is the last
      await t
        .model('User')
        .updateOne(
          { _id: uuid(other.userId) },
          { roles: [role._id], archivedAt: new Date() },
        );
      const third = await person();
      await t
        .model('User')
        .updateOne({ _id: uuid(third.userId) }, { roles: [role._id] });
      const helper = (await t.signIn(third.email)).accessToken;
      await t
        .model('User')
        .updateOne({ _id: uuid(third.userId) }, { roles: [] });
      const last = await send(
        'post',
        `/users/${String(admin._id)}/block`,
        { reason: 'the last one' },
        `Bearer ${helper}`,
      );
      expect(last.status).toBe(400);
    });
  });

  describe('DELETE /players/:id archives', () => {
    it('the player and the account stay, the account is archived', async () => {
      const p = await person();
      const res = await send('delete', `/players/${p.playerId}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        id: p.playerId,
        user: { archived: true },
      });
      expect(await t.model('Player').findById(p.playerId)).not.toBeNull();
      expect((await stored(p.userId)).archivedAt).toBeInstanceOf(Date);
    });

    it('a player with games is archived too and stays in the game', async () => {
      const [a, b] = [await person(), await person()];
      const game = await postGame(
        t,
        gameBody([a.playerId, b.playerId], { number: 21 }),
      );
      expect((await send('delete', `/players/${a.playerId}`)).status).toBe(200);
      const after = await send('get', `/games/${game.body.data.id}`);
      expect(
        after.body.data.statistics.map((s: { playerId: string }) => s.playerId),
      ).toContain(a.playerId);
    });

    it('does not take the ribbon off: 409 for a deceased person', async () => {
      const p = await person();
      await setState(p.userId, 'deceased');
      expect((await send('delete', `/players/${p.playerId}`)).status).toBe(409);
      expect((await stored(p.userId)).deceasedAt).toBeInstanceOf(Date);
    });
  });

  describe('what people see', () => {
    it('deceased is public, archived is for the signed-in only, never a date', async () => {
      const [gone, left] = [await person(), await person()];
      await setState(gone.userId, 'deceased');
      await setState(left.userId, 'archived');
      const users = async (token: string | null) => {
        const ids = `${gone.playerId},${left.playerId}`;
        const res = await send('get', `/players?ids=${ids}`, undefined, token);
        expect(JSON.stringify(res.body)).not.toMatch(/(deceased|archived)At/);
        const of = (id: string) =>
          res.body.data.find((p: { id: string }) => p.id === id).user;
        return [of(gone.playerId), of(left.playerId)];
      };

      const guest = await users(null);
      expect(guest[0].deceased).toBe(true);
      expect(guest[1]).not.toHaveProperty('archived');
      const member = await users(`Bearer ${t.userToken}`);
      expect(member[1].archived).toBe(true);
      const admin = await users(bearer(t));
      expect(admin[0].deceased).toBe(true);
      expect(admin[1].archived).toBe(true);
    });

    it('the archived leave the choices of fans and authors, the deceased stay', async () => {
      const [gone, left] = [await person(), await person()];
      await setState(gone.userId, 'deceased');
      await setState(left.userId, 'archived');
      const fans = (await send('get', '/users/fan-options')).body.data.map(
        (o: { userId: string }) => o.userId,
      );
      const authors = (await send('get', '/users/story-authors')).body.data.map(
        (o: { id: string }) => o.id,
      );
      for (const list of [fans, authors]) {
        expect(list).toContain(gone.userId);
        expect(list).not.toContain(left.userId);
      }
    });

    it('a game with an archived fan and author is saved again, a new game takes neither', async () => {
      const [a, b, fan] = [await person(), await person(), await person()];
      const body = (number: number) =>
        gameBody([a.playerId, b.playerId], {
          number,
          status: 'draft',
          fanIds: [fan.userId],
          storyAuthorId: fan.userId,
          description: 'A windy day',
        });
      const { id } = (await send('post', '/games', body(31))).body.data;
      await setState(fan.userId, 'archived');

      await lockGame(t, id);
      for (const method of ['patch', 'put'] as const) {
        const again = await send(method, `/games/${id}`, { ...body(31), id });
        expect(again.status, JSON.stringify(again.body)).toBe(200);
      }
      expect((await send('post', '/games', body(32))).status).toBe(400);
    });

    it('the fans, the author and the comments carry the mark of the deceased', async () => {
      const [a, b, fan] = [await person(), await person(), await person()];
      const game = await postGame(
        t,
        gameBody([a.playerId, b.playerId], {
          number: 41,
          fanIds: [fan.userId],
          storyAuthorId: fan.userId,
          description: 'A windy day',
        }),
      );
      const { id } = game.body.data;
      await t.model('Comment').create({
        gameId: new Types.ObjectId(id),
        authorId: fan.userId,
        authorName: 'Ann',
        text: 'Hello',
        status: 'approved',
        stage: 'moderator',
        flags: [],
        review: [],
      });
      await setState(fan.userId, 'deceased');

      const seen = (await send('get', `/games/${id}`, undefined, null)).body
        .data;
      expect(seen.fans[0].deceased).toBe(true);
      expect(seen.storyAuthorDeceased).toBe(true);
      const comments = await send(
        'get',
        `/comments?gameId=${id}`,
        undefined,
        null,
      );
      expect(comments.body.data[0].deceased).toBe(true);
      const top = await send('get', '/users/top-fans', undefined, null);
      expect(
        top.body.data.find((f: { userId: string }) => f.userId === fan.userId),
      ).toMatchObject({ deceased: true });
    });
  });

  describe('nobody gets into a closed account by a link', () => {
    it('a person is not linked to an archived player, the tournament takes none', async () => {
      const p = await person();
      await t
        .model('User')
        .updateOne({ _id: uuid(p.userId) }, { $unset: { email: '' } });
      await setState(p.userId, 'archived');
      const user = await t.model('User').create({
        name: 'New',
        surname: 'Person',
        roles: [],
      });
      const res = await send('post', `/users/${String(user._id)}/player`, {
        playerId: p.playerId,
      });
      expect(res.status).toBe(409);
      expect(
        (await send('put', `/players/${p.playerId}/tournament/2027`)).status,
      ).toBe(409);
    });
  });
});
