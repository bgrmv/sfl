// The nickname is of the person (S10.155): players.nickname is copied to users.nickname
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

interface Report {
  applied: boolean;
  players: number;
  toCopy: number;
  same: number;
  anonymized: number;
  conflicts: { playerId: string; nickname: string; userNickname: string }[];
  taken: { playerId: string; nickname: string }[];
  usersChanged: number;
}

describe('API: POST /migrations/copy-nickname-to-user', () => {
  let t: TestApp;
  let players: { id: string; nickname: string }[];

  const run = async (body?: Record<string, unknown>): Promise<Report> => {
    const res = await t
      .api()
      .post('/rest/migrations/copy-nickname-to-user')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data as Report;
  };

  const userOf = async (playerId: string) => {
    const { Types } = await import('mongoose');
    const p = await t
      .model('Player')
      .collection.findOne({ _id: new Types.ObjectId(playerId) });
    return t.model('User').collection.findOne({ _id: p!.user });
  };
  const setUser = async (playerId: string, set: Record<string, unknown>) => {
    const user = await userOf(playerId);
    await t
      .model('User')
      .collection.updateOne({ _id: user!._id }, set as never);
  };
  const setPlayer = async (playerId: string, set: Record<string, unknown>) => {
    const { Types } = await import('mongoose');
    await t
      .model('Player')
      .collection.updateOne(
        { _id: new Types.ObjectId(playerId) },
        { $set: set },
      );
  };

  beforeAll(async () => {
    t = await createTestApp();
    players = await createPlayers(t, 6);
    // As on prod before S10.155: the nickname is at the player, the user has none
    for (const p of players) {
      await setUser(p.id, { $unset: { nickname: '' } });
      await setPlayer(p.id, { nickname: p.nickname });
    }
    // [0], [1] — to copy; [2] — the same, case aside; [3] — the own nickname differs
    await setUser(players[2].id, {
      $set: { nickname: players[2].nickname.toUpperCase() },
    });
    await setUser(players[3].id, { $set: { nickname: 'Own choice' } });
    // [4] — anonymized; [5] — its nickname is taken by another person
    await setPlayer(players[4].id, { nickname: 'Former player 5' });
    await setPlayer(players[5].id, { nickname: 'Busy' });
    await t.model('User').collection.insertOne({
      _id: crypto.randomUUID() as never,
      name: 'Other',
      nickname: 'busy',
      roles: [],
    } as never);
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run counts what it would copy and changes nothing', async () => {
    const report = await run();
    expect(report).toMatchObject({
      applied: false,
      players: 6,
      toCopy: 2,
      same: 1,
      anonymized: 1,
      usersChanged: 0,
    });
    expect(report.conflicts).toEqual([
      {
        playerId: players[3].id,
        nickname: players[3].nickname,
        userNickname: 'Own choice',
      },
    ]);
    expect(report.taken).toEqual([
      { playerId: players[5].id, nickname: 'Busy' },
    ]);
    expect((await userOf(players[0].id))!.nickname).toBeUndefined();
  });

  it('apply copies the nickname to the person; an own one, a taken one and a former player stay', async () => {
    expect(await run({ apply: true })).toMatchObject({
      applied: true,
      toCopy: 2,
      usersChanged: 2,
    });
    expect((await userOf(players[0].id))!.nickname).toBe(players[0].nickname);
    expect((await userOf(players[1].id))!.nickname).toBe(players[1].nickname);
    expect((await userOf(players[3].id))!.nickname).toBe('Own choice');
    expect((await userOf(players[4].id))!.nickname).toBeUndefined();
    expect((await userOf(players[5].id))!.nickname).toBeUndefined();
  });

  it('is idempotent and recorded in the status', async () => {
    expect(await run({ apply: true })).toMatchObject({
      toCopy: 0,
      same: 3,
      usersChanged: 0,
    });
    const status = await t
      .api()
      .get('/rest/migrations/status')
      .set('Authorization', bearer(t));
    const entry = (
      status.body.data as { name: string; applied: boolean; runs: number }[]
    ).find(m => m.name === 'copy-nickname-to-user');
    expect(entry).toMatchObject({ applied: true, runs: 2 });
  });
});
