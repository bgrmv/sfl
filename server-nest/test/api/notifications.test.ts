// The notifications of a person (S10.159, GLOSSARY: Уведомление): who is told of what is a rule of
// `@sfl/domain`; here the records, their collapse, the transaction and whose they are.
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { PlayerMetadataService } from '../../src/entities/statistics';
import {
  bearer,
  createPlayers,
  editor,
  gameBody,
  moderator,
  revokeGame,
  withOrder,
} from '../helpers/fixtures';
import { createTestApp, EDITOR_EMAIL, TestApp } from '../helpers/test-app';

interface Line {
  id: string;
  kind: string;
  game: { id: string; number: number; season: number };
  by: string;
  count: number;
  at: string;
  read: boolean;
}

describe('API: notifications', () => {
  let t: TestApp;
  let ids: [string, string];
  let counter = 0;

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
  });
  afterAll(() => t.close());

  const admin = () => bearer(t);
  const edit = () => editor(t);
  const mod = () => moderator(t);
  const plain = () => `Bearer ${t.userToken}`;
  const call = (method: 'get' | 'post' | 'patch', path: string, who: string) =>
    t.api()[method](`/rest${path}`).set('Authorization', who);
  const accountId = async (email: string) =>
    String((await t.model('User').findOne({ email }).lean<any>())._id);

  const bodyWith = (goals: number) => {
    const body = gameBody(ids, { number: counter, status: 'draft' });
    body.statistics[0].goalsByFoot = goals;
    return withOrder(body);
  };
  /** A draft of the editor. */
  const draft = async () => {
    counter++;
    const res = await call('post', '/games', edit()).send(bodyWith(2));
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.data.id as string;
  };
  const take = async (id: string, who: string) => {
    await t.model('Game').updateOne({ _id: id }, { $set: { lock: null } });
    await call('post', `/games/${id}/lock`, who);
  };
  const save = async (id: string, goals: number, who: string) => {
    await take(id, who);
    const res = await call('patch', `/games/${id}`, who).send({
      ...bodyWith(goals),
      id,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  };
  const confirm = async (id: string, who: string) => {
    const res = await call('post', `/games/${id}/confirm`, who);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
  };
  const list = async (who: string, query = '') => {
    const res = await call('get', `/notifications${query}`, who);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body.data as { items: Line[]; next: string | null };
  };
  /** The lines of the person about one game, as `kind × count`. */
  const about = async (id: string, who: string) =>
    (await list(who, '?limit=100')).items.filter(n => n.game.id === id);
  const kinds = async (id: string, who: string) =>
    (await about(id, who)).map(n => n.kind).sort();
  const counts = async (who: string) =>
    (await call('get', '/notifications/counts', who)).body.data;
  const read = (id: string, who: string) =>
    call('post', `/notifications/${id}/read`, who);

  it('the way of a game: review, sent back, published, revoked', async () => {
    const id = await draft();
    await confirm(id, edit());
    expect(await kinds(id, mod())).toEqual(['confirm']);
    expect(await kinds(id, admin())).toEqual(['confirm']);
    expect(await kinds(id, edit())).toEqual([]);
    expect(await kinds(id, plain())).toEqual([]);

    // The admin changes it: a draft again, nobody waits, the creator is told
    await save(id, 3, admin());
    expect(await kinds(id, mod())).toEqual([]);
    const [changed] = await about(id, edit());
    expect(changed).toMatchObject({
      kind: 'changed',
      by: 'Admin',
      count: 1,
      read: false,
      game: { id, number: counter, season: 2024 },
    });

    await confirm(id, admin());
    expect(await kinds(id, edit())).toEqual(['changed', 'returned']);
    // The creator's vote publishes: he waits no more, the checker is told
    await confirm(id, edit());
    expect(await kinds(id, edit())).toEqual(['changed']);
    expect(await kinds(id, admin())).toEqual(['published']);

    await revokeGame(t, id);
    expect(await kinds(id, edit())).toEqual(['changed', 'revoked']);
  });

  it('the creator changes a game somebody voted for: the vote is gone and he is told', async () => {
    const id = await draft();
    await confirm(id, edit());
    await save(id, 3, admin());
    await confirm(id, admin());
    await save(id, 4, edit());
    expect(await kinds(id, admin())).toEqual(['vote-lost']);
    expect(await kinds(id, edit())).toEqual(['changed']);
  });

  it('the to-do list: a question, a reply and an item closed by the admin', async () => {
    const id = await draft();
    const asked = await call('post', `/games/${id}/todos`, mod()).send({
      text: 'Who passed?',
    });
    const todoId = asked.body.data.todos[0].id;
    expect(await kinds(id, edit())).toEqual(['question']);

    const reply = `/games/${id}/todos/${todoId}/replies`;
    await call('post', reply, edit()).send({ text: 'Bob' });
    expect(await kinds(id, mod())).toEqual(['reply']);
    await call('post', reply, mod()).send({ text: 'Sure?' });
    expect((await about(id, edit()))[0]).toMatchObject({
      kind: 'question',
      count: 2,
      by: 'Moderator',
    });

    const patch = (who: string, body: object) =>
      call('patch', `/games/${id}/todos/${todoId}`, who).send(body);
    await patch(admin(), { done: true, reason: 'He left' });
    expect(await kinds(id, mod())).toEqual(['closed', 'reply']);
    // The words of the question are never in the answer
    expect(JSON.stringify(await about(id, edit()))).not.toContain('passed');
  });

  it('a hundred saves of one sitting are one line, and a read one stays read', async () => {
    const id = await draft();
    await save(id, 3, admin());
    const [first] = await about(id, edit());
    expect((await read(first.id, edit())).status).toBe(201);

    await take(id, admin());
    for (let i = 0; i < 99; i++) {
      const res = await call('patch', `/games/${id}`, admin()).send({
        ...bodyWith(4 + (i % 2)),
        id,
      });
      expect(res.status).toBe(200);
    }
    const [line, ...rest] = await about(id, edit());
    expect(rest).toEqual([]);
    expect(line).toMatchObject({ id: first.id, count: 1, read: true });
    expect(Date.parse(line.at)).toBeGreaterThan(Date.parse(first.at));

    // After a pause a new version begins: unread again, counted from the last reading
    const pause = () =>
      t
        .model('Game')
        .updateOne(
          { _id: id },
          { $set: { 'history.$[].at': new Date(Date.now() - 3_600_000) } },
        );
    await pause();
    await save(id, 7, admin());
    expect((await about(id, edit()))[0]).toMatchObject({
      id: first.id,
      count: 1,
      read: false,
    });
    await pause();
    await save(id, 8, admin());
    expect((await about(id, edit()))[0]).toMatchObject({ count: 2 });
  });

  it('a save without changes tells nobody', async () => {
    const id = await draft();
    await save(id, 2, admin());
    expect(await kinds(id, edit())).toEqual([]);
  });

  it('events at once make one line with both counted', async () => {
    const id = await draft();
    const answers = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        call('post', `/games/${id}/todos`, i % 2 ? mod() : admin()).send({
          text: `Question ${i}`,
        }),
      ),
    );
    expect(answers.map(a => a.status)).toEqual(Array(6).fill(201));
    const lines = await about(id, edit());
    expect(lines).toHaveLength(1);
    expect(lines[0].count).toBe(6);
  });

  it('an event that fails leaves no notification and closes none', async () => {
    const id = await draft();
    await confirm(id, edit());
    await take(id, admin());
    const broken = vi
      .spyOn(t.app.get(PlayerMetadataService), 'applyGameChange')
      .mockRejectedValue(new Error('broken'));
    const res = await call('patch', `/games/${id}`, admin()).send({
      ...bodyWith(5),
      id,
    });
    broken.mockRestore();
    expect(res.status).toBe(500);
    expect(await kinds(id, edit())).toEqual([]);
    expect(await kinds(id, mod())).toEqual(['confirm']);
  });

  it('pages of a folder, the newest first, without repeats', async () => {
    const made: string[] = [];
    for (let i = 0; i < 5; i++) {
      const id = await draft();
      await call('post', `/games/${id}/todos`, mod()).send({ text: 'Why?' });
      made.unshift(id);
    }
    const seen: string[] = [];
    let next: string | null = '';
    for (let i = 0; i < 3; i++) {
      const page = await list(
        edit(),
        `?folder=questions&limit=2${next ? `&before=${next}` : ''}`,
      );
      expect(page.items.every(n => n.kind === 'question')).toBe(true);
      seen.push(...page.items.map(n => n.game.id));
      next = page.next;
    }
    expect(seen.slice(0, 5)).toEqual(made);
    expect(new Set(seen).size).toBe(seen.length);

    for (const bad of ['folder=other', 'limit=0', 'limit=101', 'before=x']) {
      expect((await call('get', `/notifications?${bad}`, edit())).status).toBe(
        400,
      );
    }
  });

  it('counts the unread by folder; read all takes one folder and nothing newer', async () => {
    await call('post', '/notifications/read', edit()).send({});
    expect(await counts(edit())).toEqual({
      total: 0,
      folders: { waiting: 0, questions: 0, changes: 0, published: 0 },
    });
    const a = await draft();
    await save(a, 5, admin());
    const b = await draft();
    await call('post', `/games/${a}/todos`, mod()).send({ text: 'Why?' });
    const [shown] = (await list(edit(), '?folder=questions')).items;
    await call('post', `/games/${b}/todos`, mod()).send({ text: 'Why?' });
    expect(await counts(edit())).toMatchObject({
      total: 3,
      folders: { questions: 2, changes: 1 },
    });

    const res = await call('post', '/notifications/read', edit()).send({
      folder: 'questions',
      until: shown.at,
    });
    expect(res.body.data).toMatchObject({
      total: 2,
      folders: { questions: 1, changes: 1 },
    });
    expect((await about(b, edit()))[0].read).toBe(false);
    expect(
      (await call('post', '/notifications/read', edit()).send({ folder: 'x' }))
        .status,
    ).toBe(400);
  });

  it('a person sees and reads only the own ones: another gets 404', async () => {
    const id = await draft();
    await call('post', `/games/${id}/todos`, mod()).send({ text: 'Why?' });
    const [mine] = await about(id, edit());

    expect((await read(mine.id, admin())).status).toBe(404);
    expect(
      (await read(new Types.ObjectId().toHexString(), edit())).status,
    ).toBe(404);
    expect((await about(id, edit()))[0].read).toBe(false);
    await call('post', '/notifications/read', admin()).send({});
    expect((await about(id, edit()))[0].read).toBe(false);
    expect((await t.api().get('/rest/notifications')).status).toBe(401);
  });

  it('without the rights to games only the publications of published games are left', async () => {
    const [open, hidden] = [await draft(), await draft()];
    const me = await accountId('user@sfl.test');
    const line = (gameId: string, kind: string) => ({
      accountId: me,
      gameId: new Types.ObjectId(gameId),
      kind,
      by: 'x',
      count: 1,
      at: new Date(),
      readAt: null,
    });
    await t
      .model('Game')
      .updateOne({ _id: open }, { $set: { status: 'published' } });
    await t
      .model('Notification')
      .insertMany([
        line(open, 'published'),
        line(open, 'changed'),
        line(hidden, 'published'),
        line(hidden, 'confirm'),
      ]);

    const { items } = await list(plain());
    expect(items.map(n => [n.game.id, n.kind])).toEqual([[open, 'published']]);
    expect(await counts(plain())).toMatchObject({
      total: 1,
      folders: { waiting: 0, changes: 0, published: 1 },
    });
    const kept = await t
      .model('Notification')
      .findOne({ accountId: me, kind: 'confirm' });
    expect((await read(String(kept._id), plain())).status).toBe(404);
  });

  it('a read line goes away after 90 days, an unread one stays; one line per person, kind, game', async () => {
    const indexes = await t.model('Notification').collection.indexes();
    expect(indexes.find(i => i.expireAfterSeconds !== undefined)).toMatchObject(
      { key: { readAt: 1 }, expireAfterSeconds: 90 * 24 * 3600 },
    );
    expect(indexes.find(i => i.unique)?.key).toEqual({
      gameId: 1,
      kind: 1,
      accountId: 1,
    });
  });

  it('the count and the list read only by an index', async () => {
    const me = await accountId(EDITOR_EMAIL);
    const count = await t
      .model('Notification')
      .collection.aggregate([
        { $match: { accountId: me, readAt: null } },
        { $group: { _id: '$kind', n: { $sum: 1 } } },
      ])
      .explain('executionStats');
    const page = await t
      .model('Notification')
      .collection.find({
        accountId: me,
        kind: { $in: ['question', 'reply', 'closed'] },
      })
      .sort({ at: -1, _id: -1 })
      .limit(20)
      .explain('executionStats');
    for (const plan of [count, page].map(p => JSON.stringify(p))) {
      expect(plan).toContain('IXSCAN');
      expect(plan).not.toContain('COLLSCAN');
    }
    // Sorted by the index: a long folder is not read whole for its first page
    expect(JSON.stringify(page)).toContain('SORT_MERGE');
    expect(page.executionStats.totalDocsExamined).toBeLessThanOrEqual(21);
  });

  it('the person leaves: the own notifications go, in the others he is nobody', async () => {
    const id = await draft();
    await call('post', `/games/${id}/todos`, admin()).send({ text: 'Why?' });
    const me = await accountId(EDITOR_EMAIL);
    expect(
      await t.model('Notification').countDocuments({ accountId: me }),
    ).not.toBe(0);
    expect(
      (await t.api().delete('/rest/me').set('Authorization', edit())).status,
    ).toBe(200);
    expect(
      await t.model('Notification').countDocuments({ accountId: me }),
    ).toBe(0);
    const { items } = await list(admin(), '?folder=published');
    expect(items.every(n => n.by !== '')).toBe(true);
  });
});
