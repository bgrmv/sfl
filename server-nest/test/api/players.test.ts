import { createTestApp, TestApp } from '../helpers/test-app';
import {
  bearer,
  createPlayers,
  gameBody,
  isSuccess,
  postGame,
} from '../helpers/fixtures';

describe('API: players', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  const auth = () => ({ Authorization: bearer(t) });

  it('creates players together with their users', async () => {
    const res = await t
      .api()
      .post('/rest/players')
      .set(auth())
      .send({
        players: [
          {
            nickname: 'Bomber',
            number: 9,
            user: { email: 'bomber@sfl.test', name: 'Gerd', surname: 'Bomber' },
          },
          {
            nickname: 'Keeper',
            number: 1,
            user: { email: 'keeper@sfl.test', name: 'Test', surname: 'Person' },
          },
        ],
      });

    expect(isSuccess(res.status)).toBe(true);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0]).toMatchObject({
      user: { nickname: 'Bomber' },
      number: 9,
    });
    expect(res.body.data[0].user).toMatchObject({ email: 'bomber@sfl.test' });
  });

  it('returns a player by id and the list without metadata by default', async () => {
    const [player] = await createPlayers(t, 1);

    const byId = await t.api().get(`/rest/players/${player.id}`);
    expect(byId.status).toBe(200);
    expect(byId.body.data).toMatchObject({
      id: player.id,
      displayName: expect.stringMatching(/^Test S\./),
    });

    const list = await t
      .api()
      .get('/rest/players')
      .query({ includeMetadata: false });
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBeGreaterThan(0);
    expect(list.body.data[0]).not.toHaveProperty('metadata');
  });

  it('filters the list by ids', async () => {
    const [a, b] = await createPlayers(t, 2);

    const res = await t
      .api()
      .get('/rest/players')
      .query({ ids: `${a.id},${b.id}`, includeMetadata: false });

    expect(res.body.data.map((p: { id: string }) => p.id).sort()).toEqual(
      [a.id, b.id].sort(),
    );
  });

  it('updates a player with PATCH', async () => {
    const [player] = await createPlayers(t, 1);
    const current = (
      await t.api().get(`/rest/players/${player.id}`).set(auth())
    ).body.data;

    const res = await t
      .api()
      .patch(`/rest/players/${player.id}`)
      .set(auth())
      .send({ nickname: 'Renamed', user: { id: current.user.id } });

    expect(isSuccess(res.status)).toBe(true);

    const after = await t.api().get(`/rest/players/${player.id}`);
    expect(after.body.data.user.nickname).toBe('Renamed');
  });

  it('DELETE archives: the player and the user stay (S8.32)', async () => {
    const [player] = await createPlayers(t, 1);

    const res = await t.api().delete(`/rest/players/${player.id}`).set(auth());
    expect(isSuccess(res.status)).toBe(true);

    const list = await t
      .api()
      .get('/rest/players')
      .set(auth())
      .query({ ids: player.id, includeMetadata: false });
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].user.archived).toBe(true);
  });

  it('recalculates the season for the given players', async () => {
    const [player] = await createPlayers(t, 1);

    const res = await t
      .api()
      .post('/rest/players/recalculations')
      .set(auth())
      .send({ seasonId: 2024, playerIds: [player.id] });

    expect(isSuccess(res.status)).toBe(true);
    expect(res.body.data).toBeNull();
  });

  describe('PATCH /players/:id: only whitelisted fields (S8.9)', () => {
    const patch = (id: string, body: object) =>
      t.api().patch(`/rest/players/${id}`).set(auth()).send(body);

    const storedUser = (email: string) =>
      t.model('User').findOne({ email }).lean();

    it('does not change roles, the Google account and unknown fields of the user', async () => {
      const [player] = await createPlayers(t, 1);
      const current = (
        await t.api().get(`/rest/players/${player.id}`).set(auth())
      ).body.data;
      const before = await storedUser(current.user.email);

      const res = await patch(player.id, {
        nickname: 'Whitelisted',
        user: {
          id: current.user.id,
          name: 'Changed',
          password: 'plain-text',
          identities: [{ provider: 'google', sub: 'taken-over' }],
          roles: [],
          isAdmin: true,
        },
        metadata: { hacked: true },
      });

      expect(isSuccess(res.status)).toBe(true);
      const after = await storedUser(current.user.email);
      expect(after.name).toBe('Changed');
      expect(after).not.toHaveProperty('password');
      expect(after).not.toHaveProperty('identities');
      expect(after.roles).toEqual(before.roles);
      expect(after).not.toHaveProperty('isAdmin');

      const stored = await t.model('Player').findById(player.id).lean();
      expect(after.nickname).toBe('Whitelisted');
      expect(JSON.stringify(stored.metadata ?? {})).not.toContain('hacked');
    });

    it('takes the user from the player, not from the body', async () => {
      const [a, b] = await createPlayers(t, 2);
      const userB = (await t.api().get(`/rest/players/${b.id}`).set(auth()))
        .body.data.user;

      await patch(a.id, { user: { id: userB.id, name: 'Intruder' } });

      const after = await t.api().get(`/rest/players/${b.id}`).set(auth());
      expect(after.body.data.user.name).not.toBe('Intruder');
    });

    it('answers 404 for a missing player and 400 for a broken id', async () => {
      expect(
        (await patch('64b7f0f0f0f0f0f0f0f0f0f0', { nickname: 'x' })).status,
      ).toBe(404);
      expect((await patch('not-an-id', { nickname: 'x' })).status).toBe(400);
    });

    it.each([
      ['empty nickname', { nickname: '' }],
      ['number out of range', { number: 0 }],
      ['unknown status', { status: 'FLYING' }],
      ['invalid email', { user: { email: 'not-an-email' } }],
    ])('answers 400: %s', async (_name, body) => {
      const [player] = await createPlayers(t, 1);

      expect((await patch(player.id, body)).status).toBe(400);
    });
  });

  describe('invalid body: 400', () => {
    it.each([
      ['no playerIds', { seasonId: 2024 }],
      ['empty playerIds', { seasonId: 2024, playerIds: [] }],
      ['season before 2010', { seasonId: 1999, playerIds: ['x'] }],
    ])('recalculate: %s', async (_name, body) => {
      const res = await t
        .api()
        .post('/rest/players/recalculations')
        .set(auth())
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe('Validation failed');
    });

    it('GET /players: includeMetadata is required to be a boolean', async () => {
      const res = await t
        .api()
        .get('/rest/players')
        .query({ includeMetadata: 'maybe' });

      expect(res.status).toBe(400);
    });

    it('GET /players/:id: an id that is only spaces', async () => {
      const res = await t.api().get('/rest/players/%20');

      expect(res.status).toBe(400);
    });
  });

  describe('personal data is not public (S8.10)', () => {
    let playerId: string;

    beforeAll(async () => {
      const [a, b] = await createPlayers(t, 2);
      playerId = a.id;
      // a game with goals gives both players season points for the charts
      await postGame(t, gameBody([a.id, b.id], { number: 30, season: 2022 }));
    });

    const PERSONAL = ['@sfl.test', 'Secret'];
    const expectNoPersonalData = (body: unknown) => {
      const text = JSON.stringify(body);
      for (const value of PERSONAL) expect(text).not.toContain(value);
    };

    const publicRoutes = () => [
      '/rest/players?includeMetadata=false',
      `/rest/players/${playerId}`,
      '/rest/charts/top-players?system=total-points&season=2022',
      '/rest/charts/top-players?system=ancient&season=2022',
    ];

    it.each([0, 1, 2, 3])(
      'public route #%i has no email and surname',
      async i => {
        const res = await t.api().get(publicRoutes()[i]);

        expect(res.status).toBe(200);
        expectNoPersonalData(res.body.data);
      },
    );

    it('charts: an unknown system or a missing season answers 400', async () => {
      const bad = [
        '/rest/charts/top-players?system=nope&season=2022',
        '/rest/charts/top-players?season=2022',
        '/rest/charts/top-players?system=ancient',
      ];
      for (const url of bad) {
        expect((await t.api().get(url)).status, url).toBe(400);
      }
    });

    it('charts still have the data needed for the labels', async () => {
      const res = await t
        .api()
        .get('/rest/charts/top-players?system=total-points&season=2022');

      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data[0]).toMatchObject({
        displayName: expect.stringMatching(/^Test S\./),
      });
    });

    it('a public player keeps the number and the first name', async () => {
      const {
        body: { data: body },
      } = await t.api().get(`/rest/players/${playerId}`);

      expect(body).toMatchObject({ id: playerId, user: { name: 'Test' } });
      expect(body.user).not.toHaveProperty('email');
      expect(body.user).not.toHaveProperty('id');
    });

    it('a garbage token on a public route is 401 and gives no data (S8.30)', async () => {
      const res = await t
        .api()
        .get('/rest/players?includeMetadata=false')
        .set('Authorization', 'Bearer garbage');

      expect(res.status).toBe(401);
      expect(res.body.data).toBeUndefined();
    });

    it('a plain USER gets the name and the surname (S10.95), no email and no id', async () => {
      const res = await t
        .api()
        .get(`/rest/players/${playerId}`)
        .set('Authorization', `Bearer ${t.userToken}`);

      expect(res.body.data.user).toMatchObject({ surname: 'Secret' });
      expect(res.body.data.user).not.toHaveProperty('id');
      expect(JSON.stringify(res.body.data)).not.toContain('@sfl.test');
    });

    it('an ADMIN gets the full user with the email, without the Google account and roles', async () => {
      const res = await t.api().get(`/rest/players/${playerId}`).set(auth());

      expect(res.body.data.user).toMatchObject({
        email: expect.stringContaining('@sfl.test'),
        surname: 'Secret',
        id: expect.any(String),
      });
      expect(res.body.data.user.hasGoogle).toBe(false);
      expect(res.body.data.user).not.toHaveProperty('identities');
      expect(res.body.data.user).not.toHaveProperty('password');
      expect(res.body.data.user).not.toHaveProperty('roles');

      const list = await t
        .api()
        .get('/rest/players?includeMetadata=false')
        .set(auth());
      expect(JSON.stringify(list.body.data)).toContain('@sfl.test');
    });

    it('an ADMIN with the token from the refresh cookie gets the full user too', async () => {
      const refreshed = await t
        .api()
        .post('/rest/auth/refresh')
        .set('Cookie', (await t.signIn('admin@sfl.test')).cookie);

      const res = await t
        .api()
        .get(`/rest/players/${playerId}`)
        .set('Authorization', `Bearer ${refreshed.body.data.accessToken}`);

      expect(res.body.data.user.email).toContain('@sfl.test');
    });
  });

  describe('statuses and all-or-nothing creation (S3.12)', () => {
    const MISSING = '64b7f0f0f0f0f0f0f0f0f0f0';
    const create = (body: unknown) =>
      t
        .api()
        .post('/rest/players')
        .set(auth())
        .send(body as object);
    const person = (n: string) => ({
      nickname: `Nick ${n}`,
      number: 5,
      user: { email: `${n}@sfl.test`, name: 'Test', surname: 'Person' },
    });

    it('a player card has no captain flag: PATCH drops it, ?isCaptain filters nothing (S10.135)', async () => {
      const [a, b] = await createPlayers(t, 2);
      await t.api().patch(`/rest/players/${a.id}`).set(auth()).send({
        isCaptain: true,
      });

      const res = await t.api().get('/rest/players?isCaptain=true');

      expect(res.status).toBe(200);
      const found = res.body.data as { id: string; isCaptain?: unknown }[];
      expect(found.map(p => p.id)).toEqual(
        expect.arrayContaining([a.id, b.id]),
      );
      expect(found.every(p => p.isCaptain === undefined)).toBe(true);
    });

    it('a missing player answers 404, a broken id 400', async () => {
      expect((await t.api().get(`/rest/players/${MISSING}`)).status).toBe(404);
      expect((await t.api().get('/rest/players/not-an-id')).status).toBe(400);
      expect(
        (await t.api().delete('/rest/players/not-an-id').set(auth())).status,
      ).toBe(400);
      expect(
        (await t.api().delete(`/rest/players/${MISSING}`).set(auth())).status,
      ).toBe(404);
    });

    it('a duplicate email answers 409, not 201', async () => {
      await create({ players: [person('twin')] });
      const res = await create({ players: [person('twin')] });

      expect(res.status).toBe(409);
    });

    it('a failed batch creates nobody: the first record is rolled back', async () => {
      await create({ players: [person('taken')] });

      const res = await create({ players: [person('fresh'), person('taken')] });

      expect(res.status).toBe(409);
      expect(
        await t.model('User').countDocuments({ email: 'fresh@sfl.test' }),
      ).toBe(0);
      expect(
        await t.model('Player').countDocuments({ nickname: 'Nick fresh' }),
      ).toBe(0);
    });

    it('the same email twice in one request answers 409 before anything is created', async () => {
      const res = await create({ players: [person('dup'), person('dup')] });

      expect(res.status).toBe(409);
      expect(
        await t.model('User').countDocuments({ email: 'dup@sfl.test' }),
      ).toBe(0);
    });

    it.each([
      ['an empty list', []],
      ['not a list', { nickname: 'x' }],
      ['no user', [{ nickname: 'x', number: 1 }]],
      ['an invalid email', [{ nickname: 'x', user: { email: 'nope' } }]],
      ['an empty nickname', [{ nickname: '', user: { email: 'a@b.co' } }]],
    ])('POST /players: %s answers 400', async (_name, body) => {
      const res = await create(body);

      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe('Validation failed');
    });

    it('GET /players?ids=bad answers 400', async () => {
      const res = await t.api().get('/rest/players').query({ ids: 'bad,ids' });

      expect(res.status).toBe(400);
    });

    it('GET /players works without includeMetadata', async () => {
      const res = await t.api().get('/rest/players');

      expect(res.status).toBe(200);
    });

    it('DELETE of a player with games archives him, the records stay (S8.32)', async () => {
      const [a, b] = await createPlayers(t, 2);
      await postGame(t, gameBody([a.id, b.id], { number: 31, season: 2021 }));

      const res = await t.api().delete(`/rest/players/${a.id}`).set(auth());

      expect(res.status).toBe(200);
      expect((await t.api().get(`/rest/players/${a.id}`)).status).toBe(200);
    });

    it('PATCH of a taken email answers 409', async () => {
      const [a, b] = await createPlayers(t, 2);
      const other = (await t.api().get(`/rest/players/${b.id}`).set(auth()))
        .body.data.user.email;

      const res = await t
        .api()
        .patch(`/rest/players/${a.id}`)
        .set(auth())
        .send({ user: { email: other } });

      expect(res.status).toBe(409);
    });

    it('every error has the same shape: { ok: false, error: { status, code, message } }', async () => {
      const responses = await Promise.all([
        t.api().get('/rest/players/not-an-id'),
        t.api().get(`/rest/players/${MISSING}`),
        t.api().post('/rest/players').set(auth()).send({ players: [] }),
        t.api().post('/rest/players'),
        t
          .api()
          .post('/rest/players')
          .set('Authorization', `Bearer ${t.userToken}`),
        create({ players: [person('twin')] }),
      ]);

      expect(responses.map(r => r.status)).toEqual([
        400, 404, 400, 401, 403, 409,
      ]);
      for (const { status, body } of responses) {
        expect(body.ok).toBe(false);
        expect(body.error).toMatchObject({
          status,
          code: expect.any(String),
          message: expect.anything(),
        });
      }
    });
  });
});

describe('API: the entrants of the captains tournament (S10.138)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  const auth = () => ({ Authorization: bearer(t) });
  const entrants = async (season = 2027) =>
    (await t.api().get(`/rest/players/tournament/${season}`)).body.data;

  it('a player joins and leaves a season; the list is public; joining twice changes nothing', async () => {
    const [a, b] = await createPlayers(t, 2);
    expect(await entrants()).toEqual({ season: 2027, playerIds: [] });

    const put = (id: string) =>
      t.api().put(`/rest/players/${id}/tournament/2027`).set(auth());
    expect((await put(a.id)).status).toBe(200);
    const twice = await put(a.id);
    expect(twice.body.data).toEqual({ season: 2027, playerIds: [a.id] });
    await put(b.id);
    expect((await entrants()).playerIds.sort()).toEqual([a.id, b.id].sort());
    expect((await entrants(2026)).playerIds).toEqual([]);

    const card = await t.api().get(`/rest/players/${a.id}`);
    expect(card.body.data.tournamentSeasons).toEqual([2027]);

    const left = await t
      .api()
      .delete(`/rest/players/${a.id}/tournament/2027`)
      .set(auth());
    expect(left.body.data).toEqual({ season: 2027, playerIds: [b.id] });
    await t.api().delete(`/rest/players/${b.id}/tournament/2027`).set(auth());
  });

  it('PATCH of the player does not change the seasons of the tournament', async () => {
    const [a] = await createPlayers(t, 1);
    const res = await t
      .api()
      .patch(`/rest/players/${a.id}`)
      .set(auth())
      .send({ tournamentSeasons: [2027] });
    expect(isSuccess(res.status)).toBe(true);
    expect((await entrants()).playerIds).not.toContain(a.id);
  });

  it('at most 10 entrants: the 11th gets 409', async () => {
    const players = await createPlayers(t, 11);
    for (const p of players.slice(0, 10)) {
      const res = await t
        .api()
        .put(`/rest/players/${p.id}/tournament/2030`)
        .set(auth());
      expect(res.status).toBe(200);
    }
    const eleventh = await t
      .api()
      .put(`/rest/players/${players[10].id}/tournament/2030`)
      .set(auth());
    expect(eleventh.status).toBe(409);
    expect((await entrants(2030)).playerIds).toHaveLength(10);
  });

  it('an invalid season is 400, an unknown player 404', async () => {
    expect((await t.api().get('/rest/players/tournament/27')).status).toBe(400);
    const unknown = await t
      .api()
      .put('/rest/players/65a000000000000000000000/tournament/2027')
      .set(auth());
    expect(unknown.status).toBe(404);
  });
});
