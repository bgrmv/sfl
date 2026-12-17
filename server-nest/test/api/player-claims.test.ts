// S10.91, ADR 0027 (item 4): "This is me". A registered person asks to be linked
// to a player; a staff member approves (the accounts are merged) or rejects.
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers, editor } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: player claims (S10.91)', () => {
  let t: TestApp;
  let userRole: unknown;

  beforeAll(async () => {
    t = await createTestApp();
    userRole = (await t.model('Role').findOne({ name: 'USER' }).lean<any>())
      ._id;
  });
  afterAll(() => t.close());

  let n = 0;
  /** A person who registered with Google: no player yet. */
  async function registered() {
    n += 1;
    const email = `claimant-${n}@gmail.test`;
    const _id = new Types.UUID();
    await t.model('User').collection.insertOne({
      _id,
      name: 'Fan',
      surname: `Number${n}`,
      email,
      roles: [userRole],
      tokenVersion: 0,
      selfRegisteredAt: new Date(),
      identities: [
        {
          provider: 'google',
          sub: `claim-sub-${n}`,
          email,
          linkedAt: new Date(),
        },
      ],
    });
    const { accessToken } = await t.signIn(email);
    return { id: String(_id), auth: `Bearer ${accessToken}` };
  }
  const player = async () => (await createPlayers(t, 1))[0];
  const playerUser = async (playerId: string) =>
    String((await t.model('Player').findById(playerId).lean<any>()).user);

  const claim = (auth: string, playerId: string, message?: string) =>
    t
      .api()
      .post('/rest/claims')
      .set('Authorization', auth)
      .send({ playerId, ...(message ? { message } : {}) });
  const mine = (auth: string) =>
    t.api().get('/rest/claims/mine').set('Authorization', auth);

  it('a registered person claims a player, sees the claim and may cancel it', async () => {
    const me = await registered();
    const p = await player();

    const res = await claim(me.auth, p.id, 'I play on Saturdays, number 7');
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: 'pending',
      message: 'I play on Saturdays, number 7',
      player: { id: p.id, nickname: p.nickname },
    });
    expect((await mine(me.auth)).body.data.id).toBe(res.body.data.id);

    const cancel = await t
      .api()
      .post(`/rest/claims/${res.body.data.id}/cancel`)
      .set('Authorization', me.auth);
    expect(cancel.status).toBe(200);
    expect((await mine(me.auth)).body.data.status).toBe('cancelled');
  });

  it('one active claim per person: a second answers 409', async () => {
    const me = await registered();
    expect((await claim(me.auth, (await player()).id)).status).toBe(201);
    expect((await claim(me.auth, (await player()).id)).status).toBe(409);
  });

  it('a player whose account signs in cannot be claimed', async () => {
    const me = await registered();
    const p = await player();
    await t.model('User').collection.updateOne(
      { _id: new Types.UUID(await playerUser(p.id)) },
      {
        $set: {
          identities: [
            { provider: 'google', sub: `owner-${p.id}`, linkedAt: new Date() },
          ],
        },
      },
    );
    expect((await claim(me.auth, p.id)).status).toBe(409);
  });

  it('a person who already has a player cannot claim another', async () => {
    const p = await player();
    const owner = await playerUser(p.id);
    const email = (
      await t.model('User').findById(new Types.UUID(owner)).lean<any>()
    ).email;
    const { accessToken } = await t.signIn(email);
    expect(
      (await claim(`Bearer ${accessToken}`, (await player()).id)).status,
    ).toBe(400);
  });

  it('nobody cancels the claim of another person', async () => {
    const me = await registered();
    const other = await registered();
    const id = (await claim(me.auth, (await player()).id)).body.data.id;
    const res = await t
      .api()
      .post(`/rest/claims/${id}/cancel`)
      .set('Authorization', other.auth);
    expect(res.status).toBe(404);
  });

  it('the staff sees the queue with the person, the Google data and the player', async () => {
    const me = await registered();
    const p = await player();
    const id = (await claim(me.auth, p.id)).body.data.id;

    const queue = await t
      .api()
      .get('/rest/claims')
      .set('Authorization', editor(t));
    const item = queue.body.data.find((c: { id: string }) => c.id === id);

    expect(item).toMatchObject({
      status: 'pending',
      claimant: {
        id: me.id,
        name: 'Fan',
        email: expect.stringContaining('@gmail.test'),
      },
      player: { id: p.id, nickname: p.nickname },
    });
  });

  it('approve merges the person into the user of the player; the other claims on it are turned down', async () => {
    const me = await registered();
    const rival = await registered();
    const p = await player();
    const into = await playerUser(p.id);
    const id = (await claim(me.auth, p.id)).body.data.id;
    const rivalId = (await claim(rival.auth, p.id)).body.data.id;

    const res = await t
      .api()
      .post(`/rest/claims/${id}/approve`)
      .set('Authorization', editor(t));

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'approved', userId: into });
    // The Google account now belongs to the user of the player
    const kept = await t
      .model('User')
      .findById(new Types.UUID(into))
      .lean<any>();
    expect(kept.identities.map((i: { sub: string }) => i.sub)).toContain(
      `claim-sub-${n - 1}`,
    );
    expect(
      await t.model('User').exists({ _id: new Types.UUID(me.id) }),
    ).toBeNull();
    const other = await t.model('PlayerClaim').findById(rivalId).lean<any>();
    expect(other.status).toBe('rejected');
    expect(other.reason).toBeTruthy();
  });

  it('reject needs a reason and keeps who decided', async () => {
    const me = await registered();
    const id = (await claim(me.auth, (await player()).id)).body.data.id;

    expect(
      (
        await t
          .api()
          .post(`/rest/claims/${id}/reject`)
          .set('Authorization', editor(t))
          .send({ reason: '' })
      ).status,
    ).toBe(400);
    const res = await t
      .api()
      .post(`/rest/claims/${id}/reject`)
      .set('Authorization', editor(t))
      .send({ reason: 'Number 7 is another person' });

    expect(res.body.data).toMatchObject({
      status: 'rejected',
      reason: 'Number 7 is another person',
    });
    expect((await mine(me.auth)).body.data.reason).toBe(
      'Number 7 is another person',
    );
    const stored = await t.model('PlayerClaim').findById(id).lean<any>();
    expect(stored.decidedBy).toBeTruthy();
    expect(stored.decidedAt).toBeInstanceOf(Date);
  });

  it('a decided claim is not decided again', async () => {
    const me = await registered();
    const id = (await claim(me.auth, (await player()).id)).body.data.id;
    await t
      .api()
      .post(`/rest/claims/${id}/reject`)
      .set('Authorization', editor(t))
      .send({ reason: 'No' });
    const again = await t
      .api()
      .post(`/rest/claims/${id}/approve`)
      .set('Authorization', editor(t));
    expect(again.status).toBe(409);
  });

  it('the staff links a person to a player without a claim: the same merge', async () => {
    const me = await registered();
    const p = await player();
    const into = await playerUser(p.id);

    const res = await t
      .api()
      .post(`/rest/users/${me.id}/player`)
      .set('Authorization', bearer(t))
      .send({ playerId: p.id });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ userId: into });
    expect(
      await t.model('User').exists({ _id: new Types.UUID(me.id) }),
    ).toBeNull();
  });

  it('a plain user sees no queue and decides nothing', async () => {
    const me = await registered();
    const id = (await claim(me.auth, (await player()).id)).body.data.id;
    expect(
      (await t.api().get('/rest/claims').set('Authorization', me.auth)).status,
    ).toBe(403);
    expect(
      (
        await t
          .api()
          .post(`/rest/claims/${id}/approve`)
          .set('Authorization', me.auth)
      ).status,
    ).toBe(403);
  });

  it('the database itself keeps one pending claim per person (S4.4: the index was dropped as a duplicate)', async () => {
    const Claim = t.model('PlayerClaim');
    await Claim.syncIndexes();
    const userId = String(new Types.UUID());
    const [a, b] = await createPlayers(t, 2);
    await Claim.create({ userId, playerId: a.id });
    await expect(Claim.create({ userId, playerId: b.id })).rejects.toThrow(
      /E11000/,
    );
    await Claim.updateOne({ userId }, { status: 'rejected' });
    await expect(
      Claim.create({ userId, playerId: b.id }),
    ).resolves.toBeTruthy();
  });
});
