// The to-do list of a game (S10.99, GLOSSARY: Чек-лист игры): questions and comments of who
// fills and checks the game; an open item stops the confirmation; never public.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  editor,
  gameBody,
  gameOrder,
  lockGame,
  moderator,
  withGoalkeepers,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: the to-do list of a game', () => {
  let t: TestApp;
  let ids: [string, string];
  let counter = 0;

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
  });
  afterAll(() => t.close());

  const admin = () => ({ Authorization: bearer(t) });
  const mod = () => ({ Authorization: moderator(t) });
  const ed = () => ({ Authorization: editor(t) });

  const draft = async () => {
    const res = await t
      .api()
      .post('/rest/games')
      .set(admin())
      .send(gameBody(ids, { number: ++counter, status: 'draft' }));
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data as { id: string; version: number };
  };
  const add = (id: string, body: object, headers = ed()) =>
    t.api().post(`/rest/games/${id}/todos`).set(headers).send(body);
  const patch = (id: string, todoId: string, body: object, headers = ed()) =>
    t.api().patch(`/rest/games/${id}/todos/${todoId}`).set(headers).send(body);
  const reply = (id: string, todoId: string, text: string, headers = ed()) =>
    t
      .api()
      .post(`/rest/games/${id}/todos/${todoId}/replies`)
      .set(headers)
      .send({ text });
  const gameOf = async (
    id: string,
    headers: Record<string, string> = admin(),
  ) => (await t.api().get(`/rest/games/${id}`).set(headers)).body.data;

  it('who fills games adds an open item: author, time, step and place are kept', async () => {
    const { id } = await draft();

    const res = await add(id, {
      text: '  Who passed for the 2nd goal?  ',
      step: 4,
      place: 'Goal order · #2',
    });

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const [todo] = res.body.data.todos;
    expect(todo).toMatchObject({
      text: 'Who passed for the 2nd goal?',
      step: 4,
      place: 'Goal order · #2',
      createdByName: 'Editor',
      doneAt: null,
    });
    expect(todo.id).toEqual(expect.any(String));
    expect(Date.parse(todo.createdAt)).not.toBeNaN();
  });

  it('an item is kept with its player or its goal; both or a wrong one are refused (S10.100)', async () => {
    const { id } = await draft();
    await add(id, { text: 'A goalkeeper?', step: 3, playerId: ids[0] });
    const res = await add(id, { text: 'Who passed?', step: 4, goal: 2 });

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const [player, goal] = (await gameOf(id, mod())).todos;
    expect(player.playerId).toBe(ids[0]);
    expect(player.goal).toBeUndefined();
    expect(goal.goal).toBe(2);
    expect(goal.playerId).toBeUndefined();

    for (const wrong of [
      { playerId: 'Kaspars' },
      { goal: 0 },
      { playerId: ids[0], goal: 1 },
    ])
      expect((await add(id, { text: 'a', ...wrong })).status).toBe(400);
  });

  it('a question by default, or a comment (S10.157)', async () => {
    const { id } = await draft();
    await add(id, { text: 'Who passed?' });
    const res = await add(id, { text: 'By head, I think', kind: 'comment' });

    expect(res.body.data.todos.map((x: { kind: string }) => x.kind)).toEqual([
      'question',
      'comment',
    ]);
    expect((await add(id, { text: 'a', kind: 'required' })).status).toBe(400);
  });

  it('only its author closes an item and opens it again (S10.157)', async () => {
    const { id } = await draft();
    const todoId = (await add(id, { text: 'Check the draft' }, mod())).body.data
      .todos[0].id;

    expect((await patch(id, todoId, { done: true })).status).toBe(403);
    // A reason helps only the admin
    expect(
      (await patch(id, todoId, { done: true, reason: 'I know' })).status,
    ).toBe(403);
    expect((await gameOf(id)).todos[0].doneAt).toBeNull();

    const closed = await patch(id, todoId, { done: true }, mod());
    expect(closed.status).toBe(200);
    expect(closed.body.data.todos[0]).toMatchObject({
      doneByName: 'Moderator',
      doneAt: expect.any(String),
      doneReason: null,
    });
    expect((await patch(id, todoId, { done: false })).status).toBe(403);
    const opened = await patch(id, todoId, { done: false }, mod());
    expect(opened.body.data.todos[0]).toMatchObject({
      doneAt: null,
      doneBy: null,
    });
  });

  it('the admin closes the item of another person with a reason, which stays in it', async () => {
    const { id } = await draft();
    const todoId = (await add(id, { text: 'Who passed?' }, mod())).body.data
      .todos[0].id;

    expect((await patch(id, todoId, { done: true }, admin())).status).toBe(400);
    const closed = await patch(
      id,
      todoId,
      { done: true, reason: 'The moderator left the league' },
      admin(),
    );
    expect(closed.body.data.todos[0]).toMatchObject({
      doneByName: 'Admin',
      doneReason: 'The moderator left the league',
    });

    expect((await patch(id, todoId, { done: false }, admin())).status).toBe(
      400,
    );
    const opened = await patch(
      id,
      todoId,
      { done: false, reason: 'He is back' },
      admin(),
    );
    const [todo] = opened.body.data.todos;
    expect(todo).toMatchObject({ doneAt: null, doneReason: null });
    // An open item keeps no "closed by": the reason stays as a reply
    expect(todo.replies.map((r: { text: string }) => r.text)).toEqual([
      'He is back',
    ]);
  });

  it('who fills and who checks reply under an item; a closed one takes no replies', async () => {
    const { id } = await draft();
    const todoId = (await add(id, { text: 'By head?' }, mod())).body.data
      .todos[0].id;

    expect((await reply(id, todoId, '  By foot  ')).status).toBe(201);
    const res = await reply(id, todoId, 'Thanks', mod());
    expect(res.body.data.todos[0].replies).toEqual([
      expect.objectContaining({ text: 'By foot', createdByName: 'Editor' }),
      expect.objectContaining({ text: 'Thanks', createdByName: 'Moderator' }),
    ]);
    // A reply closes nothing
    expect(res.body.data.todos[0].doneAt).toBeNull();

    expect((await reply(id, todoId, ' ')).status).toBe(400);
    expect((await reply(id, todoId, 'a'.repeat(501))).status).toBe(400);
    expect((await reply(id, 'nope', 'a')).status).toBe(404);
    await patch(id, todoId, { done: true }, mod());
    expect((await reply(id, todoId, 'Late')).status).toBe(409);
  });

  it('an item holds a limited number of replies', async () => {
    const { id } = await draft();
    const todoId = (await add(id, { text: 'Long talk' })).body.data.todos[0].id;
    const one = { id: 'r', text: 'a', createdBy: 'x', createdByName: 'X' };
    await t.model('Game').updateOne(
      { _id: id, 'todos.id': todoId },
      {
        $set: {
          'todos.$.replies': Array.from({ length: 50 }, () => ({
            ...one,
            createdAt: new Date(),
          })),
        },
      },
    );
    expect((await reply(id, todoId, 'One more')).status).toBe(409);
  });

  it('an item saved before S10.157 reads as a question without replies', async () => {
    const { id } = await draft();
    await t.model('Game').collection.updateOne({ number: counter }, {
      $set: {
        todos: [{ id: 'old', text: 'Old', place: '', createdBy: 'x' }],
      },
    } as never);
    expect((await gameOf(id)).todos[0]).toMatchObject({
      kind: 'question',
      replies: [],
    });
    expect((await reply(id, 'old', 'An answer')).status).toBe(201);
  });

  it('from S26/27 a game without an MVP takes no vote, before it does (S10.157)', async () => {
    const votes = async (season: number, isMVP: boolean) => {
      const body = withGoalkeepers(
        gameBody(ids, {
          number: ++counter,
          season,
          status: 'draft',
          events: gameOrder(ids),
          halfTimeAfter: 1,
        }),
      );
      body.statistics = body.statistics.map((s, i) =>
        i === 0 ? { ...s, isMVP } : s,
      );
      const created = await t.api().post('/rest/games').set(admin()).send(body);
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      return await t
        .api()
        .post(`/rest/games/${created.body.data.id}/confirm`)
        .set(admin());
    };

    const refused = await votes(2027, false);
    expect(refused.status).toBe(400);
    expect(refused.body.error.message).toContain('needs an MVP');
    expect((await votes(2027, true)).status).toBe(201);
    expect((await votes(2026, false)).status).toBe(201);
  });

  it('only its author changes the words of an item', async () => {
    const { id } = await draft();
    const todoId = (await add(id, { text: 'Kaspars in BMW?' })).body.data
      .todos[0].id;

    expect((await patch(id, todoId, { text: 'Other' }, admin())).status).toBe(
      403,
    );
    const own = await patch(id, todoId, { text: 'Kaspars in HONDA?' });
    expect(own.body.data.todos[0].text).toBe('Kaspars in HONDA?');
  });

  it('an unknown item or game answers 404, an empty text 400', async () => {
    const { id } = await draft();
    expect((await patch(id, 'nope', { done: true })).status).toBe(404);
    expect((await add('64b7f0f0f0f0f0f0f0f0ffff', { text: 'a' })).status).toBe(
      404,
    );
    expect((await add(id, { text: '  ' })).status).toBe(400);
  });

  it('an open item stops the confirmation; closed, the game is confirmed', async () => {
    const { id } = await draft();
    const todoId = (await add(id, { text: 'Second goal: by head?' })).body.data
      .todos[0].id;

    // The creator of the game votes first (S10.142)
    const refused = await t
      .api()
      .post(`/rest/games/${id}/confirm`)
      .set(admin());
    expect(refused.status).toBe(409);
    expect(refused.body.error.message).toContain('to-do list');

    await patch(id, todoId, { done: true });
    const confirmed = await t
      .api()
      .post(`/rest/games/${id}/confirm`)
      .set(admin());
    expect(confirmed.status).toBe(201);
  });

  it('the list is no change of the game: the version, the lease and the confirmations stay', async () => {
    const created = await draft();
    await lockGame(t, created.id);
    await t.api().post(`/rest/games/${created.id}/confirm`).set(admin());

    const asked = await add(created.id, { text: 'A late question' }, mod());
    // Neither is a reply (S10.157), though the admin holds the lease
    const res = await reply(created.id, asked.body.data.todos[0].id, 'So?');

    expect(res.status).toBe(201);
    expect(res.body.data.version).toBe(created.version);
    expect(res.body.data.confirmations).toHaveLength(1);
    expect(res.body.data.lock).toMatchObject({ name: expect.any(String) });
  });

  it('a save of the game keeps the list, and a forged list in the body is ignored', async () => {
    const { id } = await draft();
    await add(id, { text: 'Stay with me' });
    await lockGame(t, id);

    const body = gameBody(ids, { number: counter, status: 'draft' });
    const put = await t
      .api()
      .put(`/rest/games/${id}`)
      .set(admin())
      .send({ ...body, todos: [] });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    const patched = await t
      .api()
      .patch(`/rest/games/${id}`)
      .set(admin())
      .send({ ...body, id, todos: [{ id: 'x', text: 'forged' }] });
    expect(patched.status, JSON.stringify(patched.body)).toBe(200);

    const todos = (await gameOf(id)).todos;
    expect(todos.map((x: { text: string }) => x.text)).toEqual([
      'Stay with me',
    ]);
  });

  it('who confirms reads the list; a guest and a plain user never get it', async () => {
    const { id } = await draft();
    await add(id, { text: 'For the checkers' });
    await t
      .api()
      .post(`/rest/games/${id}/todos`)
      .set(admin())
      .send({ text: 'Closed one' });

    expect((await gameOf(id, mod())).todos).toHaveLength(2);
    // The guest does not see a draft at all; published, the list is still not his
    const all = await t
      .api()
      .get('/rest/games')
      .set({
        Authorization: `Bearer ${t.userToken}`,
      });
    for (const g of all.body.data) expect(g.todos).toBeUndefined();
  });

  it('the list stays after the publication: the history of the check', async () => {
    const { id } = await draft();
    const todoId = (await add(id, { text: 'Checked?' })).body.data.todos[0].id;
    await patch(id, todoId, { done: true });
    await t.api().post(`/rest/games/${id}/confirm`).set(admin());
    const published = (
      await t.api().post(`/rest/games/${id}/confirm`).set(mod())
    ).body.data;

    expect(published.status).toBe('published');
    expect(published.todos).toHaveLength(1);
    const guest = await t.api().get(`/rest/games/${id}`);
    expect(guest.body.data.todos).toBeUndefined();
  });
});
