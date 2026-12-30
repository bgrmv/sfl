// The additions of a game change without the confirmations (S10.226, GLOSSARY).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  editor,
  gameBody,
  moderator,
  withOrder,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: the additions of a game', () => {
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
  const post = (path: string, who: string) =>
    t.api().post(`/rest/games/${path}`).set('Authorization', who);
  const bodyOf = (over: Record<string, unknown> = {}) =>
    withOrder(gameBody(ids, { number: counter, status: 'draft', ...over }));
  const stored = (id: string) =>
    t.model('Game').findById(id).lean().exec() as any;

  const onReview = async () => {
    counter++;
    const res = await t
      .api()
      .post('/rest/games')
      .set('Authorization', admin())
      .send(bodyOf());
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const id = res.body.data.id as string;
    const vote = await post(`${id}/confirm`, admin());
    expect(vote.body.data.status, JSON.stringify(vote.body)).toBe('review');
    return id;
  };
  const published = async () => {
    const id = await onReview();
    const vote = await post(`${id}/confirm`, moderator(t));
    expect(vote.body.data.status).toBe('published');
    return id;
  };
  const add = (id: string, body: object, who = editor(t), version?: number) => {
    const req = t
      .api()
      .patch(`/rest/games/${id}/additions`)
      .set('Authorization', who);
    return (
      version === undefined ? req : req.set('If-Match', String(version))
    ).send(body);
  };

  it('a published game takes a story: the votes, the statistics and the forecast stay', async () => {
    const id = await published();
    const before = await stored(id);
    const res = await add(id, {
      description: 'A cold evening',
      staffNote: 'for us',
      kornatovskyNote: 'The round',
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);

    const after = await stored(id);
    expect(after).toMatchObject({
      status: 'published',
      description: 'A cold evening',
      staffNote: 'for us',
      kornatovskyNote: 'The round',
      version: before.version + 1,
    });
    for (const field of [
      'confirmations',
      'statistics',
      'events',
      'metadata',
      'createdBy',
      'editors',
      'kornatovskyLink',
    ])
      expect(after[field], field).toEqual(before[field]);
  });

  it('the history keeps who added it', async () => {
    const id = await published();
    await add(id, { description: 'A story' });
    const res = await t
      .api()
      .get(`/rest/games/${id}/history`)
      .set('Authorization', admin());
    const last = res.body.data.versions.at(-1);
    expect(last.name).not.toBe('Admin');
    expect(last.changes.map((c: any) => c.field)).toEqual(['description']);
  });

  it('the look of a published game changes and is public; a wrong one is refused (S10.230)', async () => {
    const id = await published();
    expect((await add(id, { look: 'new-year' })).status).toBe(200);
    expect(await stored(id)).toMatchObject({
      status: 'published',
      look: 'new-year',
    });
    const list = await t.api().get('/rest/games?limit=50');
    expect(list.body.data.find((g: any) => g.id === id).look).toBe('new-year');
    const res = await t
      .api()
      .get(`/rest/games/${id}/history`)
      .set('Authorization', admin());
    expect(
      res.body.data.versions.flatMap((v: any) =>
        (v.changes ?? []).map((c: any) => c.field),
      ),
    ).toContain('look');
    expect((await add(id, { look: 'plain' })).status).toBe(200);
    expect((await stored(id)).look).toBe('plain');
    expect((await add(id, { look: 'disco' })).status).toBe(400);
  });

  it('nothing else goes this way, not for the admin either', async () => {
    const id = await published();
    const before = await stored(id);
    for (const body of [
      { statistics: [] },
      { description: 'x', halfTimeAfter: 0 },
      { status: 'draft' },
      { playedAt: '2026-12-26T00:00:00.000Z' },
      { finalScore: [1, 0] },
      { tagIds: [] },
    ])
      expect((await add(id, body, admin())).status).toBe(400);
    expect(await stored(id)).toEqual(before);
  });

  it('a wrong link, an unknown author and a playing fan are refused', async () => {
    const id = await published();
    expect((await add(id, { kornatovskyLink: 'https://x.lv' })).status).toBe(
      400,
    );
    expect(
      (await add(id, { storyAuthorId: '00000000-0000-4000-8000-000000000000' }))
        .status,
    ).toBe(400);
    expect(
      (await add(id, { fanIds: ['00000000-0000-4000-8000-000000000000'] }))
        .status,
    ).toBe(400);
  });

  it('two people at once: the second one sees that the game was changed', async () => {
    const id = await published();
    const { version } = await stored(id);
    expect(
      (await add(id, { description: 'one' }, admin(), version)).status,
    ).toBe(200);
    expect(
      (await add(id, { description: 'two' }, editor(t), version)).status,
    ).toBe(412);
    expect((await stored(id)).description).toBe('one');
  });

  it('a game not published goes the usual way', async () => {
    expect((await add(await onReview(), { description: 'x' })).status).toBe(
      409,
    );
  });

  describe('on review', () => {
    const save = async (
      id: string,
      over: Record<string, unknown>,
      method: 'patch' | 'put' = 'patch',
    ) => {
      expect((await post(`${id}/lock`, editor(t))).status).toBe(201);
      const res = await t
        .api()
        [method](`/rest/games/${id}`)
        .set('Authorization', editor(t))
        .send({ ...bodyOf(over), ...(method === 'patch' && { id }) });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      return res.body.data;
    };

    it.each(['patch', 'put'] as const)(
      'the story of a checker leaves the game on review (%s)',
      async method => {
        const id = await onReview();
        const saved = await save(id, { description: 'A story' }, method);
        expect(saved.status).toBe('review');
        expect(saved.confirmations).toHaveLength(1);
        expect(saved.returnedBy ?? null).toBeNull();

        const vote = await post(`${id}/confirm`, moderator(t));
        expect(vote.body.data.status).toBe('published');
      },
    );

    it('a goal of a checker takes the votes back as before', async () => {
      const id = await onReview();
      const saved = await save(id, { halfTimeAfter: 0 });
      const { statistics } = bodyOf();
      statistics[0].goalsByFoot += 1;
      const goal = await save(id, { statistics, description: 'and a story' });
      expect(goal.status).toBe('draft');
      expect(goal.confirmations).toEqual([]);
      expect(saved).toBeDefined();
    });
  });
});
