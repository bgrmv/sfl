import { Types } from 'mongoose';

import { createPlayers } from '../helpers/fixtures';
import { createTestApp, TestApp, USER_EMAIL } from '../helpers/test-app';

// S10.90, ADR 0027: the own profile. The person edits the own fields; what
// Google said is shown next to them and never changed through the profile

describe('API: own profile /me (S10.90)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const get = (token: string) =>
    t.api().get('/rest/me').set('Authorization', `Bearer ${token}`);
  const patch = (token: string, body: object) =>
    t
      .api()
      .patch('/rest/me')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  /** A player's account signed in, with a Google account linked. */
  async function playerAccount() {
    const [player] = await createPlayers(t, 1);
    const row = await t.model('Player').findById(player.id);
    const email = `${player.nickname}@sfl.test`;
    await t.model('User').updateOne(
      { _id: row.user },
      {
        identities: [
          {
            provider: 'google',
            sub: `sub-${player.nickname}`,
            email: `${player.nickname}@gmail.test`,
            name: 'Google Name',
            picture: 'https://example.test/p.png',
            linkedAt: new Date('2026-12-01T10:00:00Z'),
            lastSignInAt: new Date('2026-12-15T10:00:00Z'),
          },
        ],
      },
    );
    const { accessToken } = await t.signIn(email);
    return { player, userId: String(row.user), token: accessToken };
  }

  it('shows the own fields, the services and the linked player', async () => {
    const { player, token } = await playerAccount();

    const res = await get(token);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      name: 'Test',
      surname: 'Secret',
      // The nickname of the player goes to the person (S10.155)
      nickname: player.nickname,
      player: {
        id: player.id,
        displayName: expect.stringMatching(/^Test S\./),
        number: player.number,
      },
      identities: [
        {
          provider: 'google',
          name: 'Google Name',
          email: `${player.nickname}@gmail.test`,
          linkedAt: '2026-12-01T10:00:00.000Z',
          lastSignInAt: '2026-12-15T10:00:00.000Z',
        },
      ],
    });
    expect(JSON.stringify(res.body.data)).not.toContain('sub-');
  });

  it('a user without a player sees no player', async () => {
    const res = await get(t.userToken);

    expect(res.status).toBe(200);
    expect(res.body.data.player).toBeNull();
    expect(res.body.data.identities).toEqual([]);
  });

  it('changes the own fields and nothing else', async () => {
    const { userId, token } = await playerAccount();
    const before = await t
      .model('User')
      .findById(new Types.UUID(userId))
      .lean();

    const res = await patch(token, {
      name: ' Ivan ',
      surname: 'Petrov',
      nickname: 'Lynx',
      identities: [],
      roles: [],
      email: 'other@gmail.test',
    });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      name: 'Ivan',
      surname: 'Petrov',
      nickname: 'Lynx',
    });
    const after = await t.model('User').findById(new Types.UUID(userId)).lean();
    expect(after.identities).toEqual(before.identities);
    expect(after.roles).toEqual(before.roles);
    expect(after.email).toBe(before.email);
  });

  it('a nickname is unique among users, case ignored, and can be removed', async () => {
    const a = await playerAccount();
    const b = await playerAccount();
    expect(
      (await patch(a.token, { name: 'A', surname: '', nickname: 'Owl' }))
        .status,
    ).toBe(200);

    expect(
      (await patch(b.token, { name: 'B', surname: '', nickname: 'owl' }))
        .status,
    ).toBe(409);

    const removed = await patch(a.token, {
      name: 'A',
      surname: '',
      nickname: null,
    });
    expect(removed.status).toBe(200);
    expect(removed.body.data.nickname).toBeNull();
    expect(
      (await patch(b.token, { name: 'B', surname: '', nickname: 'owl' }))
        .status,
    ).toBe(200);
  });

  it('refuses an empty name', async () => {
    const res = await patch(t.userToken, {
      name: '  ',
      surname: '',
      nickname: null,
    });
    expect(res.status).toBe(400);
  });

  it('a plain user changes his own profile', async () => {
    const res = await patch(t.userToken, {
      name: 'User',
      surname: 'Plain',
      nickname: null,
    });
    expect(res.status).toBe(200);
    const user = await t.model('User').findOne({ email: USER_EMAIL }).lean();
    expect(user.surname).toBe('Plain');
  });

  it('the person hides the own surname on the site and opens it again (S10.168)', async () => {
    const { player, userId, token } = await playerAccount();
    const hide = (hidden: unknown) =>
      t
        .api()
        .put('/rest/me/surname')
        .set('Authorization', `Bearer ${token}`)
        .send({ hidden });
    const seen = async () =>
      (await t.api().get(`/rest/players/${player.id}`)).body.data.displayName;

    const open = await hide(false);
    expect(open.status).toBe(200);
    expect(open.body.data.surnameHidden).toBe(false);
    expect(open.body.data.player.displayName).toMatch(/^Test Secret/);
    expect(await seen()).toMatch(/^Test Secret/);

    const hidden = await hide(true);
    expect(hidden.body.data).toMatchObject({
      surname: 'Secret',
      surnameHidden: true,
      player: { displayName: expect.stringMatching(/^Test S\./) },
    });
    expect(await seen()).toMatch(/^Test S\./);

    // The other fields are saved without a word about it, so it stays hidden
    await patch(token, { name: 'Test', surname: 'Secret', nickname: null });
    const stored = await t
      .model('User')
      .findById(new Types.UUID(userId))
      .lean();
    expect(stored.surnameHidden).toBe(true);
    expect((await hide('yes')).status).toBe(400);
  });

  it('the person hides the own nickname on the site and shows it again (S10.218)', async () => {
    const { player, token } = await playerAccount();
    const nickname = 'Own nickname 218';
    await patch(token, { name: 'Test', surname: 'Secret', nickname });
    const hide = (hidden: unknown) =>
      t
        .api()
        .put('/rest/me/nickname')
        .set('Authorization', `Bearer ${token}`)
        .send({ hidden });
    const seen = async () =>
      (await t.api().get(`/rest/players/${player.id}`)).body.data.user.nickname;

    expect(await seen()).toBe(nickname);
    const hidden = await hide(true);
    expect(hidden.status).toBe(200);
    // The own profile still says it, with the choice
    expect(hidden.body.data).toMatchObject({ nickname, nicknameHidden: true });
    expect(await seen()).toBeUndefined();

    // Another nickname is saved without a word about the choice, so it stays hidden
    const renamed = await patch(token, {
      name: 'Test',
      surname: 'Secret',
      nickname: 'Next nickname 218',
    });
    expect(renamed.body.data.nicknameHidden).toBe(true);
    expect(await seen()).toBeUndefined();

    expect((await hide(false)).body.data.nicknameHidden).toBe(false);
    expect(await seen()).toBe('Next nickname 218');
    expect((await hide('yes')).status).toBe(400);
  });

  it('answers 401 without a token', async () => {
    expect((await t.api().get('/rest/me')).status).toBe(401);
    expect((await t.api().patch('/rest/me').send({ name: 'X' })).status).toBe(
      401,
    );
    expect((await t.api().put('/rest/me/surname').send({})).status).toBe(401);
    expect((await t.api().put('/rest/me/nickname').send({})).status).toBe(401);
  });
});
