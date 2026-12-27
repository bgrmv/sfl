import { ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';

import { AuthService } from '../../src/entities/auth/auth.service';
import { UsersService } from '../../src/entities/users/users.service';
import { createTestApp, TestApp } from '../helpers/test-app';

// S8.22, ADR 0027: two accounts of one person become one, nothing that points
// to the account that goes is lost

describe('mergeUsers (S8.22)', () => {
  let t: TestApp;
  let userRole: Types.ObjectId;
  let moderatorRole: Types.ObjectId;

  beforeAll(async () => {
    t = await createTestApp();
    userRole = (await t.model('Role').findOne({ name: 'USER' }).lean())._id;
    moderatorRole = (
      await t.model('Role').findOne({ name: 'MODERATOR' }).lean()
    )._id;
  });
  afterAll(() => t.close());

  const users = () => t.model('User').collection;
  const merge = (from: string, into: string) =>
    t.app.get(UsersService).merge(from, into);
  const google = (sub: string) => ({
    provider: 'google',
    sub,
    email: `${sub}@gmail.test`,
    linkedAt: new Date(),
  });

  const makeUser = async (fields: Record<string, unknown>) => {
    const _id = new Types.UUID();
    await users().insertOne({
      _id,
      roles: [userRole],
      tokenVersion: 0,
      ...fields,
    });
    return String(_id);
  };
  const makePlayer = async (user: string, nickname: string) =>
    t.model('Player').collection.insertOne({
      nickname,
      user: new Types.UUID(user),
      metadata: {},
    });
  const user = (id: string) => users().findOne({ _id: new Types.UUID(id) });

  it('moves the history to the kept user and deletes the other one', async () => {
    // The player's account an admin made, and the account the person registered with
    const into = await makeUser({
      name: 'Иван',
      surname: '',
      roles: [moderatorRole],
    });
    const from = await makeUser({
      name: 'Ваня',
      surname: 'Петров',
      email: 'ivan@gmail.test',
      identities: [google('sub-ivan')],
      roles: [userRole],
    });
    await makePlayer(into, 'ivan');
    await t.model('Audit').collection.insertMany([
      {
        userId: from,
        method: 'POST',
        route: '/rest/games',
        status: 201,
        at: new Date(),
      },
      {
        userId: into,
        method: 'PUT',
        route: '/rest/games/:id',
        status: 200,
        at: new Date(),
      },
    ]);
    const game = await t.model('Game').collection.insertOne({
      number: 901,
      season: 2026,
      createdBy: from,
      // The author of the story (S10.132)
      storyAuthorId: from,
      editors: [into, from, 'someone-else'],
      confirmations: [
        { accountId: from, name: 'Ваня', at: new Date() },
        { accountId: into, name: 'Иван', at: new Date() },
      ],
      lock: {
        accountId: from,
        name: 'Ваня',
        acquiredAt: new Date(),
        expiresAt: new Date(),
      },
      revoked: { reason: 'typo', accountId: from, at: new Date() },
      // The versions (S10.158): each stays, only the ids move
      returnedBy: from,
      history: [
        { n: 1, by: from },
        { n: 2, by: into },
      ],
      historyVotes: [
        { accountId: from, n: 1 },
        { accountId: into, n: 2 },
      ],
      // The to-do list (S10.99): both items stay, only the ids move
      todos: [
        // Saved before the replies (S10.157): it has none
        { id: 't1', text: 'a', createdBy: from, doneBy: into },
        {
          id: 't2',
          text: 'b',
          createdBy: into,
          doneBy: from,
          replies: [
            { id: 'r1', text: 'c', createdBy: from },
            { id: 'r2', text: 'd', createdBy: 'someone-else' },
            { id: 'r3', text: 'e', createdBy: from },
          ],
        },
      ],
    });
    await t.model('Invitation').collection.insertOne({
      playerId: new Types.ObjectId(),
      tokenHash: 'merge-test-hash',
      expiresAt: new Date(),
      status: 'used',
      createdBy: from,
    });
    await t.app.get(AuthService).startSession(from);

    const result = await merge(from, into);

    expect(result.merged).toBe(true);
    expect(await user(from)).toBeNull();
    const kept = await user(into);
    // Its own name stays, the empty surname is taken from the other account
    expect(kept.name).toBe('Иван');
    expect(kept.surname).toBe('Петров');
    expect(kept.email).toBe('ivan@gmail.test');
    expect(kept.identities.map((i: { sub: string }) => i.sub)).toEqual([
      'sub-ivan',
    ]);
    // A merge gives no rights, and the old tokens of the kept user are void (S13.1)
    expect(kept.roles.map(String)).toEqual([String(moderatorRole)]);
    expect(kept.tokenVersion).toBe(1);

    expect(
      await t.model('Audit').collection.countDocuments({ userId: from }),
    ).toBe(0);
    expect(
      await t.model('Audit').collection.countDocuments({ userId: into }),
    ).toBe(2);
    const g = await t
      .model('Game')
      .collection.findOne({ _id: game.insertedId });
    expect(g.createdBy).toBe(into);
    expect(g.storyAuthorId).toBe(into);
    expect(g.editors).toEqual([into, 'someone-else']);
    expect(
      g.confirmations.map((c: { accountId: string }) => c.accountId),
    ).toEqual([into]);
    expect(g.lock.accountId).toBe(into);
    expect(g.revoked.accountId).toBe(into);
    expect(g.returnedBy).toBe(into);
    expect(g.history).toEqual([
      { n: 1, by: into },
      { n: 2, by: into },
    ]);
    // One point for one person: the earlier, so no change is missed
    expect(g.historyVotes).toEqual([{ accountId: into, n: 1 }]);
    expect(
      g.todos.map((x: { createdBy: string; doneBy: string }) => [
        x.createdBy,
        x.doneBy,
      ]),
    ).toEqual([
      [into, into],
      [into, into],
    ]);
    expect(
      g.todos[1].replies.map((r: { createdBy: string }) => r.createdBy),
    ).toEqual([into, 'someone-else', into]);
    expect(
      (
        await t
          .model('Invitation')
          .collection.findOne({ tokenHash: 'merge-test-hash' })
      ).createdBy,
    ).toBe(into);
    expect(
      await t.model('Session').collection.countDocuments({ userId: from }),
    ).toBe(0);
    const player = await t
      .model('Player')
      .collection.findOne({ nickname: 'ivan' });
    expect(String(player.user)).toBe(into);
  });

  it('gives the player of the other account to the kept one', async () => {
    const into = await makeUser({
      name: 'Новый',
      identities: [google('sub-new')],
    });
    const from = await makeUser({ name: 'Старый' });
    await makePlayer(from, 'old-player');

    await merge(from, into);

    const player = await t
      .model('Player')
      .collection.findOne({ nickname: 'old-player' });
    expect(String(player.user)).toBe(into);
  });

  it('the consent to show the birthday goes only with the date it was given for (S10.180)', async () => {
    const born = (day: string) => new Date(`${day}T00:00:00.000Z`);
    const shown = { birthDate: born('1990-05-17'), birthdayVisibility: 'age' };
    const merged = async (target: object) => {
      const into = await makeUser({ name: 'Kept', ...target });
      await merge(await makeUser({ name: 'Gone', ...shown }), into);
      const { birthDate, birthdayVisibility } = await t
        .model('User')
        .findById(new Types.UUID(into))
        .lean();
      return { birthDate, birthdayVisibility };
    };

    expect(await merged({})).toEqual(shown);
    // The date an admin wrote down stays, and nobody agreed to show it
    expect(await merged({ birthDate: born('1990-05-18') })).toEqual({
      birthDate: born('1990-05-18'),
      birthdayVisibility: undefined,
    });
  });

  it.each([
    ['surname', 'surnameHidden', 'S10.168'],
    ['nickname', 'nicknameHidden', 'S10.218'],
  ])('a %s hidden in either account stays hidden (%s, %s)', async (_, key) => {
    const merged = async (from: object, target: object) => {
      const into = await makeUser({ name: 'Kept', ...target });
      await merge(await makeUser({ name: 'Gone', ...from }), into);
      const user = await t.model('User').findById(new Types.UUID(into)).lean();
      return user[key];
    };
    const hidden = { [key]: true };
    expect(await merged(hidden, {})).toBe(true);
    expect(await merged(hidden, { [key]: false })).toBe(true);
    expect(await merged({}, hidden)).toBe(true);
    expect(await merged({}, {})).toBeUndefined();
  });

  it('moves the comments and the decisions of the moderator, every step of the history kept (S10.92)', async () => {
    const into = await makeUser({ name: 'Kept' });
    const from = await makeUser({ name: 'Gone' });
    const other = await makeUser({ name: 'Other' });
    const at = new Date();
    const { insertedId } = await t.model('Comment').collection.insertOne({
      gameId: new Types.ObjectId(),
      authorId: from,
      authorName: 'Gone',
      text: 'Hello',
      status: 'approved',
      review: [
        { stage: 'auto', status: 'pending', at },
        { stage: 'moderator', status: 'rejected', at, by: from },
        { stage: 'moderator', status: 'approved', at, by: other },
        { stage: 'moderator', status: 'approved', at, by: from },
      ],
    });

    await merge(from, into);

    const comment = await t
      .model('Comment')
      .collection.findOne({ _id: insertedId });
    expect(comment!.authorId).toBe(into);
    expect(comment!.review.map((s: { by?: string }) => s.by)).toEqual([
      undefined,
      into,
      other,
      into,
    ]);
  });

  it('moves the notifications; of two about one game the newer stays (S10.159)', async () => {
    const into = await makeUser({ name: 'Иван' });
    const from = await makeUser({ name: 'Ваня' });
    const [same, other] = [new Types.ObjectId(), new Types.ObjectId()];
    const line = (accountId: string, gameId: Types.ObjectId, day: number) => ({
      accountId,
      gameId,
      kind: 'changed',
      by: 'someone-else',
      count: day,
      at: new Date(Date.UTC(2026, 0, day)),
      readAt: null,
    });
    await t
      .model('Notification')
      .insertMany([
        line(into, same, 1),
        line(from, same, 2),
        line(from, other, 3),
        { ...line('third', other, 4), by: from },
      ]);

    await merge(from, into);

    const left = await t
      .model('Notification')
      .find({ gameId: { $in: [same, other] } })
      .sort({ at: 1 })
      .lean<any[]>();
    expect(left.map(n => [n.accountId, n.count, n.by])).toEqual([
      [into, 2, 'someone-else'],
      [into, 3, 'someone-else'],
      ['third', 4, into],
    ]);
  });

  it('moves the closing of a season: who closed it, did a task, opened it again (S10.140)', async () => {
    const into = await makeUser({ name: 'Иван' });
    const from = await makeUser({ name: 'Ваня' });
    const at = new Date();
    await t.model('SeasonClosing').create({
      _id: 2014,
      closedAt: at,
      closedBy: from,
      records: [
        { key: 'games', skipped: true, by: 'someone-else', at },
        { key: 'forecast', skipped: false, by: from, at },
      ],
      log: [{ action: 'closed', by: from, at }],
    });

    await merge(from, into);

    const doc = await t.model('SeasonClosing').findById(2014).lean<any>();
    expect(doc.closedBy).toBe(into);
    expect(doc.records.map((r: { by: string }) => r.by)).toEqual([
      'someone-else',
      into,
    ]);
    expect(doc.log[0].by).toBe(into);
  });

  it('refuses two Google accounts and changes nothing', async () => {
    const into = await makeUser({ name: 'A', identities: [google('sub-a')] });
    const from = await makeUser({ name: 'B', identities: [google('sub-b')] });
    await t.model('Audit').collection.insertOne({
      userId: from,
      method: 'POST',
      route: '/rest/x',
      status: 200,
      at: new Date(),
    });

    await expect(merge(from, into)).rejects.toBeInstanceOf(ConflictException);

    expect(await user(from)).not.toBeNull();
    expect(
      await t.model('Audit').collection.countDocuments({ userId: from }),
    ).toBe(1);
  });

  it('refuses a blocked account and a role above USER, and changes nothing (S13.1)', async () => {
    for (const fields of [
      { blockedAt: new Date() },
      { roles: [moderatorRole] },
    ]) {
      const into = await makeUser({ name: 'Kept' });
      const from = await makeUser({ name: 'Gone', ...fields });
      const before = await user(into);

      await expect(merge(from, into)).rejects.toBeInstanceOf(ConflictException);

      expect(await user(from)).not.toBeNull();
      expect(await user(into)).toEqual(before);
    }
  });

  it('refuses when both users have a player', async () => {
    const into = await makeUser({ name: 'C' });
    const from = await makeUser({ name: 'D' });
    await makePlayer(into, 'player-c');
    await makePlayer(from, 'player-d');

    await expect(merge(from, into)).rejects.toBeInstanceOf(ConflictException);
    expect(await user(from)).not.toBeNull();
  });

  it('refuses a user merged into itself and an unknown user to keep', async () => {
    const id = await makeUser({ name: 'E' });
    await expect(merge(id, id)).rejects.toThrow('itself');
    await expect(merge(id, String(new Types.UUID()))).rejects.toThrow(
      'not found',
    );
    expect(await user(id)).not.toBeNull();
  });

  it('a repeat finishes a merge left half done and then changes nothing', async () => {
    const into = await makeUser({ name: 'F' });
    const from = await makeUser({ name: 'G', identities: [google('sub-g')] });
    // As if an earlier run, outside a transaction, had moved only one record
    await t.model('Audit').collection.insertMany([
      {
        userId: into,
        method: 'POST',
        route: '/rest/a',
        status: 200,
        at: new Date(),
      },
      {
        userId: from,
        method: 'POST',
        route: '/rest/b',
        status: 200,
        at: new Date(),
      },
    ]);

    await merge(from, into);
    const after = await user(into);
    const again = await merge(from, into);

    expect(again.merged).toBe(false);
    expect(Object.values(again.changed).every(n => n === 0)).toBe(true);
    expect(await user(into)).toEqual(after);
    expect(
      await t.model('Audit').collection.countDocuments({ userId: into }),
    ).toBe(2);
    expect(after.identities.map((i: { sub: string }) => i.sub)).toEqual([
      'sub-g',
    ]);
  });
});
