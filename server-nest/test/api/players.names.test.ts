// S10.95: a person is called by the name and the surname; a hidden surname is for the admin area only (S10.168)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, gameBody, isSuccess, postGame } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

interface Shown {
  id: string;
  displayName: string;
  wholeName?: string;
}

describe('API: the names of the players (S10.95)', () => {
  let t: TestApp;
  let ids: string[];
  const shared = { gameId: '' };

  const readers = () => ({
    guest: {},
    user: { Authorization: `Bearer ${t.userToken}` },
    moderator: { Authorization: `Bearer ${t.moderatorToken}` },
    admin: { Authorization: bearer(t) },
  });
  const get = async (
    path: string,
    who: 'guest' | 'user' | 'moderator' | 'admin',
  ) => {
    const res = await t.api().get(`/rest${path}`).set(readers()[who]);
    expect(res.status, path).toBe(200);
    return res;
  };
  const byId = (rows: Shown[]) => ids.map(id => rows.find(r => r.id === id)!);

  beforeAll(async () => {
    t = await createTestApp();
    const res = await t
      .api()
      .post('/rest/players')
      .set('Authorization', bearer(t))
      .send({
        players: [
          ['Vanya', 7, 'Ivan', 'Zvezdin'],
          ['Vano', 10, 'Ivan', 'Zorin'],
          ['Захаров', 11, 'Oleg', 'Zaharov'],
          ['Kalns', 12, 'Juris', 'Kalns'],
          ['Sekretnik', 13, 'Anna', 'Ozola'],
        ].map(([nickname, number, name, surname]) => ({
          nickname,
          number,
          user: {
            name,
            surname,
            ...(nickname === 'Sekretnik' ? { nicknameHidden: true } : {}),
          },
        })),
      });
    expect(isSuccess(res.status)).toBe(true);
    ids = res.body.data.map((p: Shown) => p.id);
    // At the request of the person an admin hides the surname; the others stay open
    for (const id of ids.slice(0, 3)) {
      const hidden = await t
        .api()
        .patch(`/rest/players/${id}`)
        .set('Authorization', bearer(t))
        .send({ user: { surnameHidden: true } });
      expect(hidden.status).toBe(200);
    }
    const accounts = res.body.data.map(
      (p: { user: { id: string } }) => p.user.id,
    );
    const game = await postGame(t, {
      ...gameBody([ids[0], ids[2]], {
        season: 2027,
        description: 'A story',
        storyAuthorId: accounts[1],
        fanIds: [accounts[3], accounts[1], accounts[4]],
      }),
      tagIds: undefined,
    });
    expect(isSuccess(game.status)).toBe(true);
    const stored = await t.model('Game').findOne({ season: 2027 });
    shared.gameId = String(stored!._id);
    // A visitor reads the published games only
    await t
      .model('Game')
      .updateOne({ _id: stored!._id }, { $set: { status: 'published' } });
    const tagged = await t
      .api()
      .put(`/rest/players/${ids[0]}/tags`)
      .set('Authorization', bearer(t))
      .send({ labels: ['Fast'] });
    expect(isSuccess(tagged.status)).toBe(true);
    for (const authorId of [accounts[0], accounts[3], accounts[4]]) {
      await t.model('Comment').create({
        gameId: stored!._id,
        authorId,
        authorName: 'as written then',
        text: 'Good game',
        status: 'approved',
      });
    }
  });
  afterAll(() => t.close());

  it('everybody reads the open surname and "Ivan Z." for a hidden one; the staff gets the whole name beside it', async () => {
    const short = [
      'Ivan Z. #7',
      'Ivan Z. #10',
      'Oleg Z.',
      'Juris Kalns',
      'Anna Ozola',
    ];
    for (const who of ['guest', 'user', 'moderator', 'admin'] as const) {
      const rows = byId((await get('/players', who)).body.data);
      expect(
        rows.map(p => p.displayName),
        who,
      ).toEqual(short);
      expect(
        rows.map(p => p.wholeName),
        who,
      ).toEqual(
        who === 'guest' || who === 'user'
          ? Array(5).fill(undefined)
          : [
              'Ivan Zvezdin',
              'Ivan Zorin',
              'Oleg Zaharov',
              'Juris Kalns',
              'Anna Ozola',
            ],
      );
    }
  });

  it('a list of some players and one card still know the namesakes', async () => {
    const some = await get(`/players?ids=${ids[0]}`, 'guest');
    expect(some.body.data[0].displayName).toBe('Ivan Z. #7');
    const card = await get(`/players/${ids[0]}`, 'guest');
    expect(card.body.data.displayName).toBe('Ivan Z. #7');
  });

  it.each(['guest', 'user'] as const)(
    'no answer gives a %s a hidden surname, nor a hidden nickname or one that says the surname',
    async who => {
      const { gameId } = shared;
      const paths = [
        '/players',
        '/players?includeMetadata=true',
        `/players/${ids[0]}`,
        `/players/${ids[2]}`,
        `/players/${ids[4]}`,
        '/players/birthdays',
        '/players/tournament/2027',
        '/stats/players',
        `/stats/players/${ids[0]}/games?season=2027`,
        `/stats/players/${ids[0]}/profile?season=2027`,
        `/stats/compare?a=${ids[0]}&b=${ids[2]}&season=2027`,
        `/charts/top-players?system=total-points&season=2027`,
        `/charts/top-players?system=ancient&season=2027`,
        '/tags/fast',
        '/games',
        `/games/${gameId}`,
        '/games/skipped?season=2027',
        '/users/top-fans',
        '/media',
        `/comments?gameId=${gameId}`,
      ];
      for (const path of paths) {
        const res = await t.api().get(`/rest${path}`).set(readers()[who]);
        expect(res.status, `${path} ${res.text}`).toBe(200);
        expect(res.text, path).not.toMatch(
          /Zvezdin|Zorin|Zaharov|Захаров|Sekretnik/i,
        );
      }
    },
  );

  it('the story, the fans and the comments name the people by the same rule', async () => {
    const { gameId } = shared;
    const game = (await get(`/games/${gameId}`, 'guest')).body.data;
    expect(game).toMatchObject({
      storyAuthor: 'Ivan Z.',
      storyAuthorPlayerId: ids[1],
      fans: [
        { name: 'Juris Kalns', playerId: ids[3] },
        { name: 'Ivan Z.', playerId: ids[1] },
        { name: 'Anna Ozola', playerId: ids[4] },
      ],
    });
    const comments = (await get(`/comments?gameId=${gameId}`, 'guest')).body
      .data;
    expect(comments).toMatchObject([
      { name: 'Ivan Z.', playerId: ids[0] },
      { name: 'Juris Kalns', playerId: ids[3] },
      { name: 'Anna Ozola', playerId: ids[4] },
    ]);
  });

  it('the calendar of the captains is answered by ids, its names only to the staff', async () => {
    await t
      .model('User')
      .updateOne({ name: 'Oleg' }, { $set: { nickname: 'Мамыкин' } });
    await t
      .model('User')
      .updateOne({ nickname: 'Vanya' }, { $set: { nickname: 'Богдан' } });
    try {
      const path = '/players/tournament/2027';
      const guest = (await get(path, 'guest')).body.data;
      expect(guest.calendar).toEqual([
        { number: 1, first: ids[2], second: ids[0] },
      ]);
      expect(guest).not.toHaveProperty('unknown');
      const staff = (await get(path, 'moderator')).body.data;
      expect(staff.unknown).toContain('Алик');
    } finally {
      await t
        .model('User')
        .updateOne({ name: 'Oleg' }, { $set: { nickname: 'Захаров' } });
      await t
        .model('User')
        .updateOne({ nickname: 'Богдан' }, { $set: { nickname: 'Vanya' } });
    }
  });

  it('a user without rights gets nothing private, the staff the surname and the nickname', async () => {
    const card = async (who: 'guest' | 'user' | 'moderator', at = 2) =>
      (await get(`/players/${ids[at]}`, who)).body.data.user;
    expect(await card('user')).toEqual({ name: 'Oleg', initials: 'OZ' });
    // An open surname, and the nickname with it, is for everybody
    expect(await card('guest', 3)).toEqual({
      name: 'Juris',
      surname: 'Kalns',
      nickname: 'Kalns',
      initials: 'JK',
    });
    expect(await card('moderator')).toEqual({
      name: 'Oleg',
      surname: 'Zaharov',
      surnameHidden: true,
      nickname: 'Захаров',
      initials: 'OZ',
    });
  });

  it('a hidden nickname goes to the staff only, with the mark (S10.218)', async () => {
    const card = async (who: 'guest' | 'user' | 'moderator' | 'admin') =>
      (await get(`/players/${ids[4]}`, who)).body.data.user;
    const open = { name: 'Anna', surname: 'Ozola', initials: 'AO' };
    expect(await card('guest')).toEqual(open);
    expect(await card('user')).toEqual(open);
    const whole = { ...open, nickname: 'Sekretnik', nicknameHidden: true };
    expect(await card('moderator')).toEqual(whole);
    expect(await card('admin')).toMatchObject({
      nickname: 'Sekretnik',
      nicknameHidden: true,
    });
  });

  it('the captains calendar finds a captain whose nickname is hidden (S10.218)', async () => {
    const users = t.model('User');
    await users.updateOne({ name: 'Oleg' }, { nickname: 'Мамыкин' });
    await users.updateOne({ name: 'Anna' }, { nickname: 'Богдан' });
    try {
      const guest = (await get('/players/tournament/2027', 'guest')).body.data;
      expect(guest.calendar).toEqual([
        { number: 1, first: ids[2], second: ids[4] },
      ]);
    } finally {
      await users.updateOne({ name: 'Oleg' }, { nickname: 'Захаров' });
      await users.updateOne({ name: 'Anna' }, { nickname: 'Sekretnik' });
    }
  });

  it('a change answers with the new name: the list of the client takes it as it is', async () => {
    const res = await t
      .api()
      .patch(`/rest/players/${ids[1]}`)
      .set('Authorization', bearer(t))
      .send({ user: { name: 'Igor' } });
    expect(res.body.data).toMatchObject({
      displayName: 'Igor Z.',
      wholeName: 'Igor Zorin',
    });
  });

  it('opened again, the surname is back for everybody', async () => {
    const res = await t
      .api()
      .patch(`/rest/players/${ids[1]}`)
      .set('Authorization', bearer(t))
      .send({ user: { surnameHidden: false } });
    expect(res.status).toBe(200);
    const card = await get(`/players/${ids[1]}`, 'guest');
    expect(card.body.data.displayName).toBe('Igor Zorin');
  });

  it('the nickname is stored at the person only', async () => {
    const stored = await t.model('Player').collection.find({}).toArray();
    expect(stored.some(p => 'nickname' in p)).toBe(false);
  });
});
