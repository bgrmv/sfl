// S10.95: a person is called by the name and the surname; who reads decides how much of it
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, gameBody, isSuccess, postGame } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

interface Shown {
  id: string;
  displayName: string;
  shortName: string;
}

describe('API: the names of the players (S10.95)', () => {
  let t: TestApp;
  let ids: string[];

  const readers = () => ({
    guest: {},
    user: { Authorization: `Bearer ${t.userToken}` },
    admin: { Authorization: bearer(t) },
  });
  const get = async (path: string, who: 'guest' | 'user' | 'admin') => {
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
          ['Vano', 10, 'Ivan', 'Zvezdin'],
          ['Olezha', 11, 'Oleg', 'Zaharov'],
        ].map(([nickname, number, name, surname]) => ({
          nickname,
          number,
          user: { name, surname },
        })),
      });
    expect(isSuccess(res.status)).toBe(true);
    ids = res.body.data.map((p: Shown) => p.id);
    const game = await postGame(t, {
      ...gameBody([ids[0], ids[2]], { season: 2025 }),
      tagIds: undefined,
    });
    expect(isSuccess(game.status)).toBe(true);
    const tagged = await t
      .api()
      .put(`/rest/players/${ids[0]}/tags`)
      .set('Authorization', bearer(t))
      .send({ labels: ['Fast'] });
    expect(isSuccess(tagged.status)).toBe(true);
  });
  afterAll(() => t.close());

  it('a guest reads "Ivan Z.", the signed-in the whole name, namesakes with the number', async () => {
    const guest = byId((await get('/players', 'guest')).body.data);
    expect(guest.map(p => p.displayName)).toEqual([
      'Ivan Z. #7',
      'Ivan Z. #10',
      'Oleg Z.',
    ]);
    for (const who of ['user', 'admin'] as const) {
      const rows = byId((await get('/players', who)).body.data);
      expect(rows.map(p => p.displayName)).toEqual([
        'Ivan Zvezdin #7',
        'Ivan Zvezdin #10',
        'Oleg Zaharov',
      ]);
      expect(rows[2].shortName).toBe('O. Zaharov');
    }
  });

  it('a list of some players and one card still know the namesakes', async () => {
    const some = await get(`/players?ids=${ids[0]}`, 'guest');
    expect(some.body.data[0].displayName).toBe('Ivan Z. #7');
    const card = await get(`/players/${ids[0]}`, 'guest');
    expect(card.body.data.displayName).toBe('Ivan Z. #7');
  });

  it('no public answer gives a guest the whole surname', async () => {
    const season = 'season=2025';
    const paths = [
      '/players',
      `/players/${ids[0]}`,
      '/stats/players',
      `/charts/top-players?system=total-points&${season}`,
      `/charts/top-players?system=ancient&${season}`,
      '/tags/fast',
      '/games',
    ];
    for (const path of paths) {
      const { text } = await get(path, 'guest');
      expect(text, path).not.toMatch(/Zvezdin|Zaharov/);
    }
    // The same places call the signed-in reader's players by the whole name
    for (const path of paths.slice(0, 6)) {
      expect((await get(path, 'user')).text, path).toMatch(/Zvezdin/);
    }
  });

  it('a user without rights gets the surname and nothing else that is private', async () => {
    const { user } = (await get(`/players/${ids[2]}`, 'user')).body.data;
    expect(user).toEqual({
      name: 'Oleg',
      surname: 'Zaharov',
      nickname: 'Olezha',
    });
  });

  it('a change answers with the new name: the list of the client takes it as it is', async () => {
    const res = await t
      .api()
      .patch(`/rest/players/${ids[1]}`)
      .set('Authorization', bearer(t))
      .send({ user: { name: 'Igor' } });
    expect(res.body.data).toMatchObject({
      displayName: 'Igor Zvezdin',
      // "I. Zvezdin" is Ivan too
      shortName: 'Igor Zvezdin',
    });
  });

  it('the nickname is stored at the person only', async () => {
    const stored = await t.model('Player').collection.find({}).toArray();
    expect(stored.some(p => 'nickname' in p)).toBe(false);
  });
});
