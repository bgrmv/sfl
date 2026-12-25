// The queue of old games (S10.40): a note waits in a new game without statistics
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  editor,
  gameBody,
  lockGame,
  postGame,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

const NOTE = 'BMW - HONDA 6:4.\nRain, 8 players came';
const SECRET = 'A word only the staff may read';

describe('API: the queue of old games', () => {
  let t: TestApp;
  let ids: [string, string];
  const noteOnly = (number: number, more: Record<string, unknown> = {}) =>
    gameBody(ids, { number, status: 'new', statistics: [], ...more });
  const get = (path: string) =>
    t.api().get(`/rest/games/${path}`).set('Authorization', bearer(t));

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
    const made = [
      await postGame(t, noteOnly(1, { staffNote: `${NOTE} ${SECRET}` })),
      await postGame(t, noteOnly(2)),
      await postGame(t, gameBody(ids, { number: 3, status: 'draft' })),
      await postGame(t, gameBody(ids, { number: 4 })),
      await postGame(t, noteOnly(5, { status: 'skipped' })),
      await postGame(t, noteOnly(6, { kornatovskyNote: 'x'.repeat(5000) })),
    ];
    for (const res of made)
      expect(res.status, JSON.stringify(res.body)).toBe(201);
  });
  afterAll(() => t.close());

  it('counts the past Saturdays by season and names the next one', async () => {
    const { status, body } = await get('queue');
    expect(status).toBe(200);
    expect(body.data).toMatchObject({
      started: 1,
      published: 1,
      skipped: 1,
      withNote: 2,
      next: { season: 2024, number: 6 },
    });
    expect(body.data.waiting).toBe(body.data.total - 3);
    expect(body.data.archive).toBeGreaterThan(1600);
    const s2024 = body.data.seasons.find(
      (s: { season: number }) => s.season === 2024,
    );
    expect(s2024).toMatchObject({ started: 1, published: 1, skipped: 1 });
  });

  it('shows the weeks of a filter with the beginning of the note', async () => {
    const { body } = await get('queue/weeks?show=note');
    expect(body.data.total).toBe(2);
    const [six, one] = body.data.weeks;
    // A pasted round review is a source too; only its beginning is sent
    expect(six).toMatchObject({ season: 2024, number: 6, state: 'waiting' });
    expect(six.note).toHaveLength(160);
    expect(one.note).toBe(`BMW - HONDA 6:4. Rain, 8 players came ${SECRET}`);
    expect(one.gameId).toMatch(/^[0-9a-f]{24}$/);
  });

  it('gives portions and one season', async () => {
    const first = await get('queue/weeks?season=2024&limit=2');
    const second = await get('queue/weeks?season=2024&limit=2&offset=2');
    const numbers = [first, second].flatMap(r =>
      r.body.data.weeks.map((w: { number: number }) => w.number),
    );
    expect(numbers).toEqual([53, 52, 51, 50]);
    expect(first.body.data.total).toBe(50);
  });

  it.each(['show=all', 'limit=0', 'limit=501', 'offset=-1', 'season=x'])(
    'refuses ?%s',
    async query => {
      expect((await get(`queue/weeks?${query}`)).status).toBe(400);
    },
  );

  it('the note is not public: neither the queue nor the game', async () => {
    const { body } = await get('queue/weeks?show=note');
    const id = body.data.weeks[1].gameId;
    const answers = await Promise.all(
      ['queue', 'queue/weeks', id, '?season=2024', ''].map(path =>
        t.api().get(`/rest/games/${path}`),
      ),
    );
    expect(answers.map(a => a.status)).toEqual([401, 401, 404, 200, 200]);
    for (const a of answers) expect(a.text).not.toContain(SECRET);
  });

  it('who fills the game is its creator, not who pasted the note', async () => {
    const pasted = await postGame(t, noteOnly(7, { staffNote: 'Pasted' }));
    const { id, createdBy } = pasted.body.data;
    const put = (statistics?: unknown[]) =>
      t
        .api()
        .put(`/rest/games/${id}`)
        .set('Authorization', editor(t))
        .send(
          statistics
            ? noteOnly(7, { statistics, staffNote: 'Better' })
            : gameBody(ids, { number: 7, status: 'draft' }),
        );
    expect((await lockGame(t, id, editor(t))).status).toBe(201);

    // A better note is not yet the filling of the game
    expect((await put([])).body.data).toMatchObject({
      status: 'new',
      createdBy,
    });
    const filled = (await put()).body.data;
    expect(filled.status).toBe('draft');
    expect(filled.createdBy).not.toBe(createdBy);

    const vote = await t
      .api()
      .post(`/rest/games/${id}/confirm`)
      .set('Authorization', editor(t));
    expect(vote.status, JSON.stringify(vote.body)).toBe(201);
    expect(vote.body.data.status).toBe('review');
  });
});
