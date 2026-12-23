// The captain is who led a team in a game (S10.135): the hand-set flag isCaptain leaves the player cards
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

interface Report {
  applied: boolean;
  players: number;
  playersChanged: number;
}

describe('API: POST /migrations/drop-player-captain-flag', () => {
  let t: TestApp;
  let ids: string[];

  const run = async (body?: Record<string, unknown>): Promise<Report> => {
    const res = await t
      .api()
      .post('/rest/migrations/drop-player-captain-flag')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data as Report;
  };
  const flags = async () =>
    (await t.model('Player').collection.find({}).toArray()).map(
      p => p.isCaptain,
    );

  beforeAll(async () => {
    t = await createTestApp();
    ids = (await createPlayers(t, 3)).map(p => p.id);
    const players = t.model('Player').collection;
    const { Types } = await import('mongoose');
    await players.updateOne(
      { _id: new Types.ObjectId(ids[0]) },
      { $set: { isCaptain: true } },
    );
    await players.updateOne(
      { _id: new Types.ObjectId(ids[1]) },
      { $set: { isCaptain: false } },
    );
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run counts the cards with the flag and changes nothing', async () => {
    expect(await run()).toEqual({
      applied: false,
      players: 2,
      playersChanged: 0,
    });
    expect((await flags()).sort()).toEqual([false, true, undefined]);
  });

  it('apply removes the flag from every card', async () => {
    expect(await run({ apply: true })).toEqual({
      applied: true,
      players: 2,
      playersChanged: 2,
    });
    expect(await flags()).toEqual([undefined, undefined, undefined]);
  });

  it('is idempotent and recorded in the status', async () => {
    expect(await run({ apply: true })).toEqual({
      applied: true,
      players: 0,
      playersChanged: 0,
    });
    const status = await t
      .api()
      .get('/rest/migrations/status')
      .set('Authorization', bearer(t));
    const entry = (
      status.body.data as { name: string; applied: boolean; runs: number }[]
    ).find(m => m.name === 'drop-player-captain-flag');
    expect(entry).toMatchObject({ applied: true, runs: 2 });
  });
});
