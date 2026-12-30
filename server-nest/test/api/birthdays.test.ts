import { Types } from 'mongoose';

import { bearer, createPlayers } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

// S10.180: the person sets the own birth date and who sees it. Without that choice nobody is
// told, the year leaves the server only as the age of who shows it.

const DAY_MS = 86_400_000;
/** The birth date of a person who turns 30 in `days`. */
const bornFor = (days: number) => {
  const on = new Date(Date.now() + days * DAY_MS);
  return new Date(
    Date.UTC(on.getUTCFullYear() - 30, on.getUTCMonth(), on.getUTCDate()),
  )
    .toISOString()
    .slice(0, 10);
};

describe('API: birthdays with the consent of the person (S10.180)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  async function account() {
    const [player] = await createPlayers(t, 1);
    const row = await t.model('Player').findById(player.id);
    const { accessToken } = await t.signIn(`${player.nickname}@sfl.test`);
    return {
      playerId: player.id as string,
      userId: String(row.user),
      token: accessToken,
    };
  }
  const get = (token: string) =>
    t.api().get('/rest/me/birthday').set('Authorization', `Bearer ${token}`);
  const put = (token: string, body: object) =>
    t
      .api()
      .put('/rest/me/birthday')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const stored = (userId: string) =>
    t.model('User').findById(new Types.UUID(userId)).lean();
  const shownOf = async (playerId: string) => {
    const res = await t.api().get('/rest/players/birthdays');
    expect(res.status).toBe(200);
    return res.body.data.find(
      (b: { playerId: string }) => b.playerId === playerId,
    );
  };

  it('nothing is set at first; a date will be shown by the day and the month (S10.234)', async () => {
    const { token } = await account();
    expect((await get(token)).body.data).toEqual({
      birthDate: null,
      visibility: 'day',
    });
  });

  it('a date an admin wrote down is shown without the age (S10.234)', async () => {
    const { token, playerId } = await account();
    await t
      .api()
      .patch(`/rest/players/${playerId}`)
      .set('Authorization', bearer(t))
      .send({ user: { birthDate: bornFor(0) } });

    expect((await get(token)).body.data).toEqual({
      birthDate: bornFor(0),
      visibility: 'day',
    });
    const shown = await shownOf(playerId);
    expect(shown).toMatchObject({ inDays: 0 });
    expect(shown).not.toHaveProperty('turns');
  });

  it('a player added with a date is shown too (S10.234)', async () => {
    const res = await t
      .api()
      .post('/rest/players')
      .set('Authorization', bearer(t))
      .send({
        players: [
          {
            nickname: 'BornToday',
            number: 77,
            user: { name: 'Born', surname: 'Today', birthDate: bornFor(0) },
          },
        ],
      });
    expect(res.status).toBe(201);
    const row = await t.model('Player').findOne({ number: 77 });
    expect(await shownOf(String(row._id))).toMatchObject({ inDays: 0 });
  });

  it('who hides the birthday stays hidden when an admin changes the date (S10.234)', async () => {
    const { token, playerId } = await account();
    await put(token, { birthDate: bornFor(1), visibility: 'hidden' });
    for (const birthDate of [bornFor(0), null, bornFor(0)]) {
      await t
        .api()
        .patch(`/rest/players/${playerId}`)
        .set('Authorization', bearer(t))
        .send({ user: { birthDate } });
    }
    expect((await get(token)).body.data.visibility).toBe('hidden');
    expect(await shownOf(playerId)).toBeUndefined();
  });

  it('a date from before S10.234 is not shown until the migration', async () => {
    const { token, userId, playerId } = await account();
    await t
      .model('User')
      .collection.updateOne({ _id: new Types.UUID(userId) } as never, {
        $set: { birthDate: new Date(bornFor(0)) },
      });
    expect((await get(token)).body.data.visibility).toBe('hidden');
    expect(await shownOf(playerId)).toBeUndefined();
  });

  it('the day and the month: no age and no year for the visitors', async () => {
    const { token, playerId } = await account();
    const res = await put(token, { birthDate: bornFor(3), visibility: 'day' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ birthDate: bornFor(3), visibility: 'day' });
    expect(await shownOf(playerId)).toEqual({
      playerId,
      on: new Date(Date.now() + 3 * DAY_MS).toISOString().slice(0, 10),
      inDays: 3,
    });
  });

  it('with the age, and hidden again at once', async () => {
    const { token, playerId } = await account();
    await put(token, { birthDate: bornFor(0), visibility: 'age' });
    expect(await shownOf(playerId)).toMatchObject({ inDays: 0, turns: 30 });

    await put(token, { birthDate: bornFor(0), visibility: 'hidden' });
    expect(await shownOf(playerId)).toBeUndefined();
  });

  it('later than in the third month ahead is not told (S10.235)', async () => {
    const { token, playerId } = await account();
    await put(token, { birthDate: bornFor(60), visibility: 'day' });
    expect(await shownOf(playerId)).toMatchObject({ inDays: 60 });
    await put(token, { birthDate: bornFor(130), visibility: 'day' });
    expect(await shownOf(playerId)).toBeUndefined();
  });

  it('without the date the age goes too, by the person and by an admin', async () => {
    const { token, userId, playerId } = await account();
    await put(token, { birthDate: bornFor(0), visibility: 'age' });
    const res = await put(token, { birthDate: null, visibility: 'age' });
    expect(res.body.data).toEqual({ birthDate: null, visibility: 'day' });
    expect(await stored(userId)).not.toHaveProperty('birthdayVisibility');

    await put(token, { birthDate: bornFor(0), visibility: 'age' });
    const patch = (birthDate: string | null) =>
      t
        .api()
        .patch(`/rest/players/${playerId}`)
        .set('Authorization', bearer(t))
        .send({ user: { birthDate } });
    expect((await patch(null)).status).toBe(200);
    expect((await patch(bornFor(0))).status).toBe(200);
    expect(await shownOf(playerId)).not.toHaveProperty('turns');
  });

  it.each(['blockedAt', 'archivedAt', 'deceasedAt'])(
    'a person with %s is not greeted',
    async state => {
      const { token, userId, playerId } = await account();
      await put(token, { birthDate: bornFor(0), visibility: 'day' });
      expect(await shownOf(playerId)).toBeDefined();
      await t
        .model('User')
        .updateOne({ _id: new Types.UUID(userId) }, { [state]: new Date() });
      expect(await shownOf(playerId)).toBeUndefined();
    },
  );

  it('leaving erases the choice with the date', async () => {
    const { token, userId, playerId } = await account();
    await put(token, { birthDate: bornFor(0), visibility: 'day' });
    await t.api().delete('/rest/me').set('Authorization', `Bearer ${token}`);
    const user = await stored(userId);
    expect(user).not.toHaveProperty('birthDate');
    expect(user).not.toHaveProperty('birthdayVisibility');
    expect(await shownOf(playerId)).toBeUndefined();
  });

  it('no other answer carries the date or the choice', async () => {
    const { token, playerId, userId } = await account();
    const birthDate = bornFor(1);
    await put(token, { birthDate, visibility: 'age' });
    for (const res of [
      await t.api().get('/rest/players'),
      await t.api().get(`/rest/players/${playerId}`),
      await t.api().get('/rest/players/birthdays'),
      await t.api().get('/rest/players').set('Authorization', bearer(t)),
      await t
        .api()
        .get(`/rest/users/${userId}`)
        .set('Authorization', bearer(t)),
      await t.api().get('/rest/users').set('Authorization', bearer(t)),
      await t.api().get('/rest/me').set('Authorization', `Bearer ${token}`),
      await t
        .api()
        .get('/rest/auth/whoami')
        .set('Authorization', `Bearer ${token}`),
    ]) {
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toMatch(
        new RegExp(`birthDate|irthdayVisibility|${birthDate}`),
      );
    }
  });

  it.each([
    ['a date in the future', { birthDate: '2999-01-01', visibility: 'day' }],
    ['a date before 1900', { birthDate: '1899-12-31', visibility: 'day' }],
    ['no such day', { birthDate: '1990-02-30', visibility: 'day' }],
    ['an unknown choice', { birthDate: '1990-02-20', visibility: 'all' }],
    ['no choice', { birthDate: '1990-02-20' }],
  ])('answers 400 to %s', async (_name, body) => {
    const { token } = await account();
    expect((await put(token, body)).status).toBe(400);
  });

  it('401 without a token', async () => {
    expect((await t.api().get('/rest/me/birthday')).status).toBe(401);
    expect((await t.api().put('/rest/me/birthday').send({})).status).toBe(401);
  });
});
