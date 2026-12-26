import { Types } from 'mongoose';

import { createTestApp, TestApp, USER_EMAIL } from '../helpers/test-app';

// S10.169: how the pages open for the person. Kept at the account, told with the
// session, changed by the person alone

describe('API: own preferences (S10.169)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());
  beforeEach(async () => {
    await t.model('User').updateMany({}, { $unset: { preferences: '' } });
  });

  const patch = (body: unknown, token = t.userToken) =>
    t
      .api()
      .patch('/rest/me/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send(body as object);
  const session = async (token = t.userToken) =>
    (
      await t
        .api()
        .get('/rest/auth/whoami')
        .set('Authorization', `Bearer ${token}`)
    ).body.data;

  it('nothing chosen: an empty object, the site decides', async () => {
    expect((await session()).preferences).toEqual({});
  });

  it('a choice is kept, comes with the session and leaves the others alone', async () => {
    const first = await patch({ season: 'career', view: 'cards' });
    expect(first.status).toBe(200);
    expect(first.body.data).toEqual({ season: 'career', view: 'cards' });

    const second = await patch({ values: 'game', system: 'Positional' });
    const all = {
      season: 'career',
      view: 'cards',
      values: 'game',
      system: 'Positional',
    };
    expect(second.body.data).toEqual(all);
    expect((await session()).preferences).toEqual(all);
  });

  it('the theme is one of the choices (S10.50)', async () => {
    const res = await patch({ theme: 'auto' });
    expect(res.body.data).toEqual({ theme: 'auto' });
    expect((await session()).preferences).toEqual({ theme: 'auto' });
    expect((await patch({ theme: null })).body.data).toEqual({});
  });

  it('the language is one of the choices (S10.203)', async () => {
    const res = await patch({ language: 'lv' });
    expect(res.body.data).toEqual({ language: 'lv' });
    expect((await session()).preferences).toEqual({ language: 'lv' });
    expect((await patch({ language: null })).body.data).toEqual({});
  });

  it('`null` gives the choice back to the site', async () => {
    await patch({ season: 'last', lastSeason: 2026, view: 'table' });
    const res = await patch({ season: null, lastSeason: null });
    expect(res.body.data).toEqual({ view: 'table' });
  });

  it.each([
    [{ season: '2026' }],
    [{ view: 'list' }],
    [{ values: 1 }],
    [{ system: 'Modern' }],
    [{ lastSeason: 1999 }],
    [{ lastSeason: 2026.5 }],
    [{ theme: 'blue' }],
    [{ language: 'de' }],
    [{ font: 'big' }],
    [{ 'season.$ne': 'career' }],
  ])('400 for %j, nothing is written', async body => {
    expect((await patch(body)).status).toBe(400);
    expect((await session()).preferences).toEqual({});
  });

  it('only the own account changes, and nobody else reads the choice', async () => {
    await patch({ view: 'cards' });
    expect((await session(t.token)).preferences).toEqual({});

    const user = await t.model('User').findOne({ email: USER_EMAIL });
    expect(user.toJSON()).not.toHaveProperty('preferences');
  });

  it('401 without a token', async () => {
    const res = await t.api().patch('/rest/me/preferences').send({});
    expect(res.status).toBe(401);
  });

  it('leaving erases the preferences', async () => {
    const { _id } = await t.model('User').create({
      name: 'Leaving',
      surname: 'Person',
      email: 'leaving@sfl.test',
      roles: [(await t.model('Role').findOne({ name: 'USER' }))._id],
      preferences: { view: 'cards' },
    });
    const { accessToken } = await t.signIn('leaving@sfl.test');
    const res = await t
      .api()
      .delete('/rest/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    const left = await t
      .model('User')
      .findById(new Types.UUID(String(_id)))
      .lean();
    expect(left.preferences).toBeUndefined();
  });
});
