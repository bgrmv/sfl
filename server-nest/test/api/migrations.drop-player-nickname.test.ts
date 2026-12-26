// S10.95: the nickname is of the person, players.nickname goes away
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: POST /migrations/drop-player-nickname', () => {
  let t: TestApp;
  let ids: string[];

  const run = async (body?: Record<string, unknown>) => {
    const res = await t
      .api()
      .post('/rest/migrations/drop-player-nickname')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data;
  };
  const players = () => t.model('Player').collection;
  const stored = (id: string) =>
    players().findOne({ _id: new Types.ObjectId(id) });
  const setUser = async (id: string, update: Record<string, unknown>) => {
    const player = await stored(id);
    await t
      .model('User')
      .collection.updateOne({ _id: player!.user }, update as never);
  };

  beforeAll(async () => {
    t = await createTestApp();
    ids = (await createPlayers(t, 4)).map(p => p.id);
    // As before S10.95: every player has a nickname of his own
    for (const [i, nickname] of [
      'One',
      'Two',
      'Former player 3',
      'Lost',
    ].entries()) {
      await players().updateOne(
        { _id: new Types.ObjectId(ids[i]) },
        { $set: { nickname } },
      );
    }
    // [0] and [1] are namesakes; [2] left the league; the person of [3] got no nickname
    await setUser(ids[2], {
      $set: { name: '', surname: '' },
      $unset: { nickname: '' },
    });
    await setUser(ids[3], {
      $set: { name: 'Anna' },
      $unset: { nickname: '' },
    });
  });
  afterAll(() => t.close());

  it('a dry run reports and changes nothing', async () => {
    expect(await run()).toMatchObject({
      applied: false,
      players: 4,
      toDrop: 3,
      kept: [{ playerId: ids[3], nickname: 'Lost' }],
      withoutWholeName: [{ playerId: ids[2] }],
      namesakes: [{ name: 'Test Secret', playerIds: [ids[0], ids[1]] }],
      playersChanged: 0,
    });
    expect((await stored(ids[0]))!.nickname).toBe('One');
  });

  it('apply removes them; the one the person did not get stays', async () => {
    expect(await run({ apply: true })).toMatchObject({ playersChanged: 3 });
    for (const id of ids.slice(0, 3)) {
      expect(await stored(id)).not.toHaveProperty('nickname');
    }
    expect((await stored(ids[3]))!.nickname).toBe('Lost');
  });

  it('is idempotent; once the person has a nickname the last one goes too', async () => {
    expect(await run({ apply: true })).toMatchObject({
      toDrop: 0,
      playersChanged: 0,
    });
    await setUser(ids[3], { $set: { nickname: 'Lost' } });
    expect(await run({ apply: true })).toMatchObject({
      kept: [],
      playersChanged: 1,
    });
    const status = await t
      .api()
      .get('/rest/migrations/status')
      .set('Authorization', bearer(t));
    expect(
      status.body.data.find(
        (m: { name: string }) => m.name === 'drop-player-nickname',
      ),
    ).toMatchObject({ applied: true, runs: 3 });
  });
});
