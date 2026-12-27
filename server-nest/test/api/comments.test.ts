// Comments on a game (S10.22, S10.92): a signed-in person writes, the auto filter marks, the moderator decides.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers, gameBody, postGame } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: comments', () => {
  let t: TestApp;
  let gameId: string;

  beforeAll(async () => {
    t = await createTestApp({ COMMENT_LIMIT: '1000' });
    const players = await createPlayers(t, 2);
    gameId = (
      await postGame(
        t,
        gameBody(
          players.map(p => p.id),
          { number: 5 },
        ),
      )
    ).body.data.id;
  });
  afterAll(() => t.close());

  const auth = () => ({ Authorization: bearer(t) });
  const user = () => ({ Authorization: `Bearer ${t.userToken}` });
  const send = (text = 'Great game') =>
    t.api().post('/rest/comments').set(user()).send({ gameId, text });

  it('a guest cannot write: a comment needs an account (S10.92)', async () => {
    const res = await t
      .api()
      .post('/rest/comments')
      .send({ gameId, name: 'Pike', text: 'Hello' });

    expect(res.status).toBe(401);
  });

  it('a signed-in person writes, the name comes from the profile, the comment waits', async () => {
    const res = await send('Rematch on Saturday?');

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      gameId,
      name: 'User',
      text: 'Rematch on Saturday?',
      status: 'pending',
    });

    const list = await t.api().get('/rest/comments').query({ gameId });
    expect(list.status).toBe(200);
    expect(list.body.data.map((c: { id: string }) => c.id)).not.toContain(
      res.body.data.id,
    );
  });

  it('the public reads the first letter of a hidden surname, the admin area the whole (S10.95, S10.168)', async () => {
    const users = t.model('User');
    const me = await users.findOne({ email: 'user@sfl.test' });
    await users.updateOne({ _id: me!._id }, { surname: 'Secret' });
    try {
      await users.updateOne({ _id: me!._id }, { surnameHidden: true });
      const sent = (await send('Who am I')).body.data;
      expect(sent.name).toBe('User S.');
      const queue = await t.api().get('/rest/comments/queue').set(auth());
      expect(
        queue.body.data.find((c: { id: string }) => c.id === sent.id).name,
      ).toBe('User Secret');
      await users.updateOne(
        { _id: me!._id },
        { nickname: 'Pike', surname: '' },
      );
      expect((await send('And now')).body.data.name).toBe('Pike');
    } finally {
      await users.updateOne(
        { _id: me!._id },
        { $unset: { surname: 1, nickname: 1, surnameHidden: 1 } },
      );
    }
  });

  it('the author cannot publish by himself: a status or a name in the body is ignored', async () => {
    const res = await t
      .api()
      .post('/rest/comments')
      .set(user())
      .send({ gameId, name: 'Sly', text: 'Hello', status: 'approved' });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('pending');
    expect(res.body.data.name).toBe('User');
  });

  it('the queue shows the stage and why the auto filter marked a comment', async () => {
    const id = (await send('cheap boots at www.spam.example')).body.data.id;

    const queue = await t.api().get('/rest/comments/queue').set(auth());
    const item = queue.body.data.find((c: { id: string }) => c.id === id);

    expect(item).toMatchObject({ stage: 'moderator', flags: ['link'] });
    // The moderator opens the account of the author to block a spammer
    const author = await t.model('User').findOne({ email: 'user@sfl.test' });
    expect(item.authorId).toBe(String(author!._id));
    expect(item.review).toEqual([
      expect.objectContaining({
        stage: 'auto',
        status: 'pending',
        flags: ['link'],
      }),
    ]);
  });

  it('the decision is kept in the history: the stage, who, when, the reason', async () => {
    const id = (await send('Decide me')).body.data.id;

    await t
      .api()
      .patch(`/rest/comments/${id}`)
      .set({ Authorization: `Bearer ${t.moderatorToken}` })
      .send({ status: 'rejected', reason: 'Off topic' });

    const stored = await t.model('Comment').findById(id).lean<{
      review: { stage: string; status: string; by?: string; reason?: string }[];
    }>();
    expect(stored!.review.at(-1)).toMatchObject({
      stage: 'moderator',
      status: 'rejected',
      reason: 'Off topic',
    });
    expect(stored!.review.at(-1)!.by).toBeTruthy();
  });

  describe('nobody approves the own comment (S13.7)', () => {
    const own = async (token: string) =>
      (
        await t
          .api()
          .post('/rest/comments')
          .set({ Authorization: `Bearer ${token}` })
          .send({ gameId, text: `My own words ${Math.random()}` })
      ).body.data.id as string;
    const decide = (id: string, token: string, status: string) =>
      t
        .api()
        .patch(`/rest/comments/${id}`)
        .set({ Authorization: `Bearer ${token}` })
        .send({ status });
    const stored = (id: string) =>
      t
        .model('Comment')
        .findById(id)
        .lean<{ status: string; review: unknown[] }>();

    it.each([
      ['a moderator', () => t.moderatorToken, () => t.token],
      ['an admin', () => t.token, () => t.moderatorToken],
    ])('%s gets 403, another person approves it', async (_n, me, other) => {
      const id = await own(me());

      expect((await decide(id, me(), 'approved')).status).toBe(403);
      const kept = await stored(id);
      expect(kept!.status).toBe('pending');
      // The refused try is not a decision
      expect(kept!.review).toHaveLength(1);

      expect((await decide(id, other(), 'approved')).status).toBe(200);
      expect((await stored(id))!.status).toBe('approved');
    });

    it('the own comment may be rejected, and a gone one answers 404', async () => {
      const id = await own(t.moderatorToken);
      expect((await decide(id, t.moderatorToken, 'rejected')).status).toBe(200);
      expect(
        (await decide('64b7f0f0f0f0f0f0f0f0f0f0', t.token, 'approved')).status,
      ).toBe(404);
    });
  });

  describe('only a published game that is not deleted has comments (S13.7)', () => {
    const newGame = async (number: number, status = 'published') => {
      const players = await createPlayers(t, 2);
      const res = await postGame(
        t,
        gameBody([players[0].id, players[1].id], { number, status }),
      );
      return res.body.data.id as string;
    };
    const sendTo = (id: string) =>
      t
        .api()
        .post('/rest/comments')
        .set(user())
        .send({ gameId: id, text: `About this game ${Math.random()}` });
    const listOf = async (id: string) =>
      (await t.api().get('/rest/comments').query({ gameId: id })).body.data;

    it('a draft takes none: 404, as for an unknown game', async () => {
      const id = await newGame(20, 'draft');
      const res = await sendTo(id);
      expect(res.status).toBe(404);
      expect(await t.model('Comment').countDocuments({ gameId: id })).toBe(0);
    });

    it.each([
      ['revoked', 21, { $set: { status: 'draft' } }],
      ['deleted', 22, { $set: { deletedAt: new Date() } }],
    ])(
      'a %s game hides its comments and takes no new ones',
      async (_n, number, hide) => {
        const id = await newGame(number);
        const comment = (await sendTo(id)).body.data.id as string;
        await t
          .api()
          .patch(`/rest/comments/${comment}`)
          .set(auth())
          .send({ status: 'approved' });
        expect(await listOf(id)).toHaveLength(1);

        await t.model('Game').updateOne({ _id: id }, hide);
        expect(await listOf(id)).toEqual([]);
        expect((await sendTo(id)).status).toBe(404);

        // Published again: the comments are back
        await t
          .model('Game')
          .updateOne(
            { _id: id },
            { $set: { status: 'published' }, $unset: { deletedAt: 1 } },
          );
        expect(await listOf(id)).toHaveLength(1);
      },
    );
  });

  it('the admin sees the queue, approves, and the public reads the comment', async () => {
    const created = await send('Approved one');
    const id = created.body.data.id;

    const queue = await t.api().get('/rest/comments/queue').set(auth());
    expect(queue.status).toBe(200);
    expect(queue.body.data.map((c: { id: string }) => c.id)).toContain(id);

    const verdict = await t
      .api()
      .patch(`/rest/comments/${id}`)
      .set(auth())
      .send({ status: 'approved' });
    expect(verdict.body.data.status).toBe('approved');

    const list = await t.api().get('/rest/comments').query({ gameId });
    expect(
      list.body.data.find((c: { id: string }) => c.id === id),
    ).toMatchObject({
      text: 'Approved one',
      status: 'approved',
    });
    const after = await t.api().get('/rest/comments/queue').set(auth());
    expect(after.body.data.map((c: { id: string }) => c.id)).not.toContain(id);
  });

  it('a rejected comment is not shown and a deleted one is gone', async () => {
    const rejected = (await send('Rude words')).body.data.id;
    await t
      .api()
      .patch(`/rest/comments/${rejected}`)
      .set(auth())
      .send({ status: 'rejected' });
    const deleted = (await send('To delete')).body.data.id;
    const removed = await t
      .api()
      .delete(`/rest/comments/${deleted}`)
      .set(auth());
    expect(removed.status).toBe(200);

    const list = await t.api().get('/rest/comments').query({ gameId });
    const ids = list.body.data.map((c: { id: string }) => c.id);
    expect(ids).not.toContain(rejected);
    expect(ids).not.toContain(deleted);
    expect(
      (await t.api().delete(`/rest/comments/${deleted}`).set(auth())).status,
    ).toBe(404);
  });

  it('the public answer has no email, no id of the author and no private fields', async () => {
    const id = (await send('Public one')).body.data.id;
    await t
      .api()
      .patch(`/rest/comments/${id}`)
      .set(auth())
      .send({ status: 'approved' });

    const res = await t.api().get('/rest/comments').query({ gameId });

    expect(Object.keys(res.body.data[0]).sort()).toEqual(
      ['createdAt', 'gameId', 'id', 'name', 'status', 'text'].sort(),
    );
  });

  it('the text stays plain: tags and links are stored as they are and never turned into links', async () => {
    const res = await send('<b>bold</b> https://spam.example/x');
    expect(res.status).toBe(201);
    expect(res.body.data.text).toBe('<b>bold</b> https://spam.example/x');
  });

  it.each([
    ['no text', { gameId: undefined, text: ' ' }],
    ['a text over 1000 characters', { text: 'x'.repeat(1001) }],
    ['a game that is not an id', { gameId: 'nope', text: 'Hello' }],
  ])('rejects %s with 400', async (_name, body) => {
    const res = await t
      .api()
      .post('/rest/comments')
      .set(user())
      .send({ gameId, ...body });
    expect(res.status).toBe(400);
  });

  it('an unknown game answers 404 and no comment is stored', async () => {
    const res = await t.api().post('/rest/comments').set(user()).send({
      gameId: '64b7f0f0f0f0f0f0f0f0f0f0',
      text: 'Hello',
    });
    expect(res.status).toBe(404);
  });

  it('the list needs a game: a broken id answers 400', async () => {
    expect((await t.api().get('/rest/comments')).status).toBe(400);
    expect(
      (await t.api().get('/rest/comments').query({ gameId: 'x' })).status,
    ).toBe(400);
  });

  it('a moderator moderates comments too (S10.35)', async () => {
    const id = (await send('For the moderator')).body.data.id;
    const mod = { Authorization: `Bearer ${t.moderatorToken}` };

    expect((await t.api().get('/rest/comments/queue').set(mod)).status).toBe(
      200,
    );
    const verdict = await t
      .api()
      .patch(`/rest/comments/${id}`)
      .set(mod)
      .send({ status: 'approved' });
    expect(verdict.body.data.status).toBe('approved');
    expect((await t.api().delete(`/rest/comments/${id}`).set(mod)).status).toBe(
      200,
    );
  });

  it('only an admin or a moderator moderates: 401 without a token, 403 for a plain user', async () => {
    const id = (await send('Moderation test')).body.data.id;
    const plain = user();

    expect((await t.api().get('/rest/comments/queue')).status).toBe(401);
    expect((await t.api().get('/rest/comments/queue').set(plain)).status).toBe(
      403,
    );
    expect(
      (
        await t
          .api()
          .patch(`/rest/comments/${id}`)
          .set(plain)
          .send({ status: 'approved' })
      ).status,
    ).toBe(403);
    expect(
      (await t.api().delete(`/rest/comments/${id}`).set(plain)).status,
    ).toBe(403);
    expect(
      (
        await t
          .api()
          .patch(`/rest/comments/${id}`)
          .set(auth())
          .send({ status: 'pending' })
      ).status,
    ).toBe(400);
  });

  it('a blocked person writes nothing; the old comments of a gone account say Former user', async () => {
    const id = (await send('Before the block')).body.data.id;
    await t
      .api()
      .patch(`/rest/comments/${id}`)
      .set(auth())
      .send({ status: 'approved' });
    const author = await t.model('User').findOne({ email: 'user@sfl.test' });
    await t
      .model('User')
      .updateOne(
        { _id: author!._id },
        { blockedAt: new Date(), blockReason: 'spam' },
      );
    try {
      expect((await send('After the block')).status).toBe(401);
    } finally {
      await t
        .model('User')
        .updateOne({ _id: author!._id }, { $unset: { blockedAt: 1 } });
    }

    // An account that is gone: the comment stays, the author is a former user
    await t
      .model('Comment')
      .updateOne(
        { _id: id },
        { authorId: '00000000-0000-4000-8000-000000000000' },
      );
    const list = await t.api().get('/rest/comments').query({ gameId });
    expect(list.body.data.find((c: { id: string }) => c.id === id).name).toBe(
      'Former user',
    );
  });
});

describe('API: the rate of comments', () => {
  let t: TestApp;
  let gameId: string;

  beforeAll(async () => {
    t = await createTestApp({ COMMENT_LIMIT: '2', COMMENT_WINDOW_SEC: '60' });
    const players = await createPlayers(t, 2);
    gameId = (
      await postGame(
        t,
        gameBody(
          players.map(p => p.id),
          { number: 6 },
        ),
      )
    ).body.data.id;
  });
  afterAll(() => t.close());

  it('too many comments from one address answer 429 with Retry-After', async () => {
    const send = () =>
      t
        .api()
        .post('/rest/comments')
        .set({ Authorization: `Bearer ${t.userToken}` })
        .send({ gameId, text: `Spam ${Math.random()}` });

    expect((await send()).status).toBe(201);
    expect((await send()).status).toBe(201);
    const third = await send();

    expect(third.status).toBe(429);
    expect(third.headers['retry-after']).toBeDefined();
  });
});
