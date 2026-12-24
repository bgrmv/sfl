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

  it('the nickname goes to the person too: on creation and on a rename (S10.155)', async () => {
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
    const player = await t.model('Player').findById(playerId).lean();
    expect(player.nickname).not.toBe('OTHER');
  });
});
