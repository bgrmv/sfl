// The birthdays are shown to everybody, the own choice to hide stays (S10.234)
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: POST /migrations/show-birthdays', () => {
  let t: TestApp;
  let users: unknown[];

  const run = async (body: object = {}) => {
    const res = await t
      .api()
      .post('/rest/migrations/show-birthdays')
      .set('Authorization', bearer(t))
      .send(body);
    expect(res.status).toBe(201);
    return res.body.data;
  };
  const choices = async () => {
    const rows = await t
      .model('User')
      .collection.find({ _id: { $in: users as never[] } })
      .toArray();
    return users.map(
      id => rows.find(r => String(r._id) === String(id))?.birthdayVisibility,
    );
  };

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 5);
    const rows = await Promise.all(
      players.map(p =>
        t.model('Player').collection.findOne({ _id: new Types.ObjectId(p.id) }),
      ),
    );
    users = rows.map(r => r!.user);
    const birthDate = new Date('1991-03-02');
    const states = [
      { birthDate },
      { birthDate, birthdayVisibility: 'hidden' },
      { birthDate, birthdayVisibility: 'age' },
      { birthDate: null },
      {},
    ];
    for (const [i, $set] of states.entries()) {
      if (Object.keys($set).length)
        await t
          .model('User')
          .collection.updateOne({ _id: users[i] } as never, { $set });
    }
  });
  afterAll(() => t.close());

  it('a dry run counts and writes nothing', async () => {
    expect(await run()).toEqual({
      applied: false,
      includeHidden: false,
      withDate: 3,
      toShow: 1,
      hidden: 1,
      usersChanged: 0,
    });
    expect(await choices()).toEqual([
      undefined,
      'hidden',
      'age',
      undefined,
      undefined,
    ]);
  });

  it('shows the day to who has a date and no choice, and to nobody else', async () => {
    expect(await run({ apply: true })).toMatchObject({
      applied: true,
      usersChanged: 1,
    });
    expect(await choices()).toEqual([
      'day',
      'hidden',
      'age',
      undefined,
      undefined,
    ]);
  });

  it('a second run changes nothing', async () => {
    expect(await run({ apply: true })).toMatchObject({
      toShow: 0,
      usersChanged: 0,
    });
  });

  it('with includeHidden: a dry run counts the hidden too, applying opens them, the age stays', async () => {
    expect(await run({ includeHidden: true })).toMatchObject({
      applied: false,
      toShow: 1,
      hidden: 1,
      usersChanged: 0,
    });
    expect((await choices())[1]).toBe('hidden');
    expect(await run({ apply: true, includeHidden: true })).toMatchObject({
      usersChanged: 1,
    });
    expect(await choices()).toEqual([
      'day',
      'day',
      'age',
      undefined,
      undefined,
    ]);
  });

  it('an unknown option is refused', async () => {
    const res = await t
      .api()
      .post('/rest/migrations/show-birthdays')
      .set('Authorization', bearer(t))
      .send({ apply: true, hidden: true });
    expect(res.status).toBe(400);
  });
});
