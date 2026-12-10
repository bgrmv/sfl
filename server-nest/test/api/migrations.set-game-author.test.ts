// The author of a game (createdBy) is the first of its editors for the games saved before the field
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers, gameBody } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

interface Report {
  applied: boolean;
  games: number;
  gamesChanged: number;
}

describe('API: POST /migrations/set-game-author', () => {
  let t: TestApp;

  const run = async (body?: Record<string, unknown>): Promise<Report> => {
    const res = await t
      .api()
      .post('/rest/migrations/set-game-author')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data as Report;
  };

  beforeAll(async () => {
    t = await createTestApp();
    const ids = (await createPlayers(t, 2)).map(p => p.id);
    const games = t.model('Game').collection;
    await games.insertMany([
      { ...gameBody(ids, { number: 1 }), editors: ['a', 'b'], metadata: {} },
      { ...gameBody(ids, { number: 2 }), editors: [], metadata: {} },
      {
        ...gameBody(ids, { number: 3 }),
        editors: ['x'],
        createdBy: 'kept',
        metadata: {},
      },
    ]);
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run counts the games without an author and changes nothing', async () => {
    expect(await run()).toMatchObject({
      applied: false,
      games: 1,
      gamesChanged: 0,
    });
    expect(
      await t
        .model('Game')
        .collection.countDocuments({ createdBy: { $exists: true } }),
    ).toBe(1);
  });

  it('apply sets the first editor, leaves a game with an author or without editors', async () => {
    expect(await run({ apply: true })).toMatchObject({
      applied: true,
      gamesChanged: 1,
    });
    const by = async (number: number) =>
      (await t.model('Game').collection.findOne<any>({ number }))?.createdBy;
    expect(await by(1)).toBe('a');
    expect(await by(2)).toBeUndefined();
    expect(await by(3)).toBe('kept');
  });

  it('is idempotent', async () => {
    expect(await run({ apply: true })).toMatchObject({
      games: 0,
      gamesChanged: 0,
    });
  });
});
