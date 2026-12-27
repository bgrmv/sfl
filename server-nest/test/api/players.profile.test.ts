import { createTestApp, TestApp } from '../helpers/test-app';
import { bearer, isSuccess } from '../helpers/fixtures';

// The page Add player and the card of a player (S10.106): the name, the surname and the
// birth date belong to the person, the nickname, the number and the note to the player.
// The note and the birth date are for who keeps players only.
describe('API: the profile of a player for the staff (S10.106)', () => {
  let t: TestApp;
  let playerId: string;

  beforeAll(async () => {
    t = await createTestApp();
    const res = await t
      .api()
      .post('/rest/players')
      .set('Authorization', bearer(t))
      .send({
        players: [
          {
            nickname: 'Twin',
            number: 14,
            note: 'The tall one, plays on the left',
            user: { name: 'Ivan', surname: 'Petrov', birthDate: '1991-03-02' },
          },
        ],
      });
    expect(isSuccess(res.status)).toBe(true);
    playerId = res.body.data[0].id;
  });

  afterAll(() => t.close());

  const card = (token?: string) => {
    const req = t.api().get(`/rest/players/${playerId}`);
    return token ? req.set('Authorization', token) : req;
  };

  it('creates the player with the note and the person with the birth date', async () => {
    const player = await t.model('Player').findById(playerId).lean();
    expect(player.note).toBe('The tall one, plays on the left');
    const user = await t.model('User').findById(player.user).lean();
    expect(user).toMatchObject({ name: 'Ivan', surname: 'Petrov' });
    expect(user.birthDate).toEqual(new Date('1991-03-02T00:00:00.000Z'));
  });

  it('the card shows the note and the birth date to who keeps players', async () => {
    const res = await card(bearer(t));

    expect(res.status).toBe(200);
    expect(res.body.data.note).toBe('The tall one, plays on the left');
    expect(res.body.data.user).toMatchObject({
      name: 'Ivan',
      surname: 'Petrov',
      birthDate: '1991-03-02',
    });
  });

  it('a guest and a plain user see neither the note nor the birth date', async () => {
    for (const res of [await card(), await card(`Bearer ${t.userToken}`)]) {
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toMatch(
        /The tall one|birthDate|1991-03-02|"note"/,
      );
    }
  });

  it('the list never carries the birth date; the note only for the staff', async () => {
    const staff = await t
      .api()
      .get('/rest/players')
      .set('Authorization', bearer(t));
    const guest = await t.api().get('/rest/players');

    expect(JSON.stringify(staff.body)).not.toMatch(/birthDate|1991-03-02/);
    expect(
      staff.body.data.find((p: { id: string }) => p.id === playerId).note,
    ).toBe('The tall one, plays on the left');
    expect(JSON.stringify(guest.body)).not.toMatch(/The tall one|"note"/);
  });

  it('PATCH changes the note; a note longer than 500 characters is refused', async () => {
    const patch = (note: string) =>
      t
        .api()
        .patch(`/rest/players/${playerId}`)
        .set('Authorization', bearer(t))
        .send({ note });

    expect(isSuccess((await patch('From Riga')).status)).toBe(true);
    expect((await t.model('Player').findById(playerId).lean()).note).toBe(
      'From Riga',
    );
    expect((await patch('x'.repeat(501))).status).toBe(400);
  });

  it('a birth date in the future is refused on creation', async () => {
    const res = await t
      .api()
      .post('/rest/players')
      .set('Authorization', bearer(t))
      .send({
        players: [
          {
            nickname: 'Later',
            user: { name: 'Test', surname: 'Person', birthDate: '2999-01-01' },
          },
        ],
      });

    expect(res.status).toBe(400);
  });

  it('a footballer has a name and a surname: without either the creation is refused', async () => {
    for (const user of [
      { name: 'Ivan' },
      { surname: 'Petrov' },
      { name: ' ', surname: 'Petrov' },
    ]) {
      const res = await t
        .api()
        .post('/rest/players')
        .set('Authorization', bearer(t))
        .send({ players: [{ nickname: 'Nameless', user }] });
      expect(res.status).toBe(400);
    }
  });

  it('PATCH cannot empty the name or the surname', async () => {
    const res = await t
      .api()
      .patch(`/rest/players/${playerId}`)
      .set('Authorization', bearer(t))
      .send({ user: { surname: '' } });

    expect(res.status).toBe(400);
  });

  it('the nickname goes to the person, not to the player: on creation and on a rename (S10.155)', async () => {
    const userOf = async () => {
      const player = await t.model('Player').findById(playerId).lean();
      return t.model('User').findById(player.user).lean();
    };
    expect((await userOf()).nickname).toBe('Twin');
    const res = await t
      .api()
      .patch(`/rest/players/${playerId}`)
      .set('Authorization', bearer(t))
      .send({ nickname: 'Tall' });
    expect(isSuccess(res.status)).toBe(true);
    expect((await userOf()).nickname).toBe('Tall');
    const guest = await card();
    expect(guest.body.data.user.nickname).toBe('Tall');
  });

  it('a nickname is not required: several players without one, and it can be taken away (S10.218)', async () => {
    const res = await t
      .api()
      .post('/rest/players')
      .set('Authorization', bearer(t))
      .send({
        players: ['First', 'Second'].map(name => ({
          number: 5,
          user: { name, surname: 'Unnamed' },
        })),
      });
    expect(isSuccess(res.status)).toBe(true);
    const ids: string[] = res.body.data.map((p: { id: string }) => p.id);
    const change = (id: string, body: object) =>
      t
        .api()
        .patch(`/rest/players/${id}`)
        .set('Authorization', bearer(t))
        .send(body);

    for (const [i, id] of ids.entries()) {
      expect((await change(id, { nickname: `Given ${i}` })).status).toBe(200);
      const cleared = await change(id, {
        nickname: null,
        user: { surnameHidden: true },
      });
      expect(cleared.status).toBe(200);
      expect(cleared.body.data.displayName).toMatch(/^(First|Second) U\.$/);
      const player = await t.model('Player').findById(id).lean();
      const user = await t.model('User').findById(player.user).lean();
      expect(user).not.toHaveProperty('nickname');
    }
    // A body without a word about it keeps the nickname
    await change(ids[0], { nickname: 'Kept' });
    const kept = await change(ids[0], { number: 6 });
    expect(kept.body.data.user.nickname).toBe('Kept');
  });

  it('a nickname another person has is refused with 409, nothing changes (S10.155)', async () => {
    const other = await t
      .api()
      .post('/rest/players')
      .set('Authorization', bearer(t))
      .send({
        players: [
          { nickname: 'Other', user: { name: 'Anna', surname: 'Orlova' } },
        ],
      });
    expect(isSuccess(other.status)).toBe(true);
    const taken = await t
      .api()
      .post('/rest/players')
      .set('Authorization', bearer(t))
      .send({
        players: [
          { nickname: 'other', user: { name: 'Olga', surname: 'Popova' } },
        ],
      });
    expect(taken.status).toBe(409);
    const rename = await t
      .api()
      .patch(`/rest/players/${playerId}`)
      .set('Authorization', bearer(t))
      .send({ nickname: 'OTHER' });
    expect(rename.status).toBe(409);
    expect((await card()).body.data.user.nickname).not.toBe('OTHER');
  });

  describe('the usual position, the first year and the number (S10.184)', () => {
    const patch = (body: object, token = bearer(t)) =>
      t
        .api()
        .patch(`/rest/players/${playerId}`)
        .set('Authorization', token)
        .send(body);
    const stored = () => t.model('Player').findById(playerId).lean();

    it('PATCH writes them, null takes each of them away', async () => {
      const set = await patch({
        number: 21,
        position: 'DEF',
        positionDetail: 'SEA',
        startYear: 2014,
      });
      expect(isSuccess(set.status)).toBe(true);
      expect(await stored()).toMatchObject({
        number: 21,
        position: 'DEF',
        positionDetail: 'SEA',
        startYear: 2014,
      });
      expect((await card(bearer(t))).body.data.startYear).toBe(2014);

      const cleared = await patch({
        number: null,
        position: null,
        positionDetail: null,
        startYear: null,
      });
      expect(isSuccess(cleared.status)).toBe(true);
      const player = await stored();
      for (const key of ['number', 'position', 'positionDetail', 'startYear'])
        expect(player).not.toHaveProperty(key);
      // Nothing else went away with them
      expect(player.user).toBeTruthy();
    });

    it('the first year is for who keeps players, in the card and in the list', async () => {
      await patch({ startYear: 2014 });
      const guest = await t.api().get('/rest/players');
      for (const res of [
        await card(),
        await card(`Bearer ${t.userToken}`),
        guest,
      ])
        expect(JSON.stringify(res.body)).not.toContain('startYear');
    });

    it('New: fewer than five games, and never a player of earlier years (S10.46)', async () => {
      const marks = async () => {
        const list = await t.api().get('/rest/players?includeMetadata=true');
        const plain = await t.api().get('/rest/players');
        const of = (res: { body: { data: { id: string }[] } }) =>
          res.body.data.find(p => p.id === playerId);
        return [(await card()).body.data, of(list), of(plain)].map(
          p => (p as { newcomer?: boolean }).newcomer,
        );
      };
      const games = (totalGames: number) =>
        t
          .model('Player')
          .updateOne(
            { _id: playerId },
            { $set: { metadata: { byCareer: { totalGames } } } },
          );

      await patch({ startYear: null });
      // The light list has no statistics, so it says nothing
      expect(await marks()).toEqual([true, true, undefined]);
      await games(5);
      expect(await marks()).toEqual([undefined, undefined, undefined]);
      await games(1);
      await patch({ startYear: 2014 });
      expect(await marks()).toEqual([undefined, undefined, undefined]);
    });

    it('a year before the league or in the future is refused', async () => {
      const next = new Date().getUTCFullYear() + 1;
      for (const startYear of [1979, next, 2014.5, '2014'])
        expect((await patch({ startYear })).status).toBe(400);
    });

    it('a new player may have them at once', async () => {
      const res = await t
        .api()
        .post('/rest/players')
        .set('Authorization', bearer(t))
        .send({
          players: [
            {
              nickname: 'Keeper',
              position: 'GK',
              startYear: 2020,
              user: { name: 'Olga', surname: 'Test' },
            },
          ],
        });
      expect(isSuccess(res.status)).toBe(true);
      expect(
        await t.model('Player').findById(res.body.data[0].id).lean(),
      ).toMatchObject({ position: 'GK', startYear: 2020 });
    });

    it('a change and an archiving of a player are in the log of the actions', async () => {
      const created = await t
        .api()
        .post('/rest/players')
        .set('Authorization', bearer(t))
        .send({
          players: [
            { nickname: 'Leaver', user: { name: 'Left', surname: 'Test' } },
          ],
        });
      const id = created.body.data[0].id;
      await patch({ note: 'logged' });
      await t
        .api()
        .delete(`/rest/players/${id}`)
        .set('Authorization', bearer(t));

      const log = await t
        .api()
        .get('/rest/audit')
        .set('Authorization', bearer(t));
      const written = log.body.data.map(
        (e: { method: string; route: string }) => `${e.method} ${e.route}`,
      );
      expect(written).toEqual(
        expect.arrayContaining([
          'PATCH /rest/players/:id',
          'DELETE /rest/players/:id',
        ]),
      );
    });
  });
});
