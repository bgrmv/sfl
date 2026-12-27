// The fans of a game: people of the site, a fan belongs to a game (S10.141, GLOSSARY: Болельщик).
import { gameWeek, seasonOf } from '@sfl/domain';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  gameBody,
  lockGame,
  moderator,
  postGame,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

interface Option {
  userId: string;
  label: string;
  playerId: string | null;
  kind: 'player' | 'user' | 'fan';
  recent: boolean;
}

describe('API: the fans of a game', () => {
  let t: TestApp;
  let ids: [string, string];
  let watcher: { id: string; nickname: string; userId: string };
  let counter = 20;

  const userOfPlayer = async (playerId: string) =>
    String(
      (await t.model('Player').findById(playerId).lean<{ user: unknown }>())!
        .user,
    );
  const roleId = async (name: string) =>
    (await t.model('Role').findOne({ name }).lean<{ _id: unknown }>())!._id;
  const person = async (fields: Record<string, unknown>) =>
    String((await t.model('User').create({ roles: [], ...fields }))._id);

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 3);
    ids = [players[0].id, players[1].id];
    watcher = { ...players[2], userId: await userOfPlayer(players[2].id) };
  });
  afterAll(() => t.close());

  const admin = () => ({ Authorization: bearer(t) });
  const user = () => ({ Authorization: `Bearer ${t.userToken}` });

  const newFan = (name: string, surname: string) =>
    t.api().post('/rest/users/fans').set(admin()).send({ name, surname });
  const options = async () =>
    (await t.api().get('/rest/users/fan-options').set(admin())).body
      .data as Option[];

  const post = (overrides: Record<string, unknown>) =>
    t
      .api()
      .post('/rest/games')
      .set(admin())
      .send(
        gameBody(ids, { number: ++counter, status: 'draft', ...overrides }),
      );

  const patch = async (game: { id: string; number: number }, extra: object) => {
    await lockGame(t, game.id);
    return t
      .api()
      .patch(`/rest/games/${game.id}`)
      .set(admin())
      .send({
        ...gameBody(ids, { number: game.number, status: 'draft' }),
        id: game.id,
        ...extra,
      });
  };

  it('POST /users/fans writes a person down as a fan once', async () => {
    const created = await newFan(' Zane ', ' Ozola ');
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body.data).toEqual({
      userId: expect.any(String),
      label: 'Zane Ozola',
      playerId: null,
      kind: 'fan',
      recent: false,
    });
    const stored = await t
      .model('User')
      .findById(new Types.UUID(created.body.data.userId))
      .lean<any>();
    // No mark on the profile: a fan belongs to a game
    expect(stored.fanSince).toBeUndefined();
    expect(stored.roles).toEqual([]);
    expect(stored.email ?? null).toBeNull();

    // The same person again, whatever the letters: he is chosen, not made twice
    expect((await newFan('zane', 'OZOLA')).status).toBe(409);
    expect((await newFan('Solo', ' ')).status).toBe(400);
  });

  it('a USER neither lists the candidates nor writes fans down', async () => {
    expect(
      (await t.api().get('/rest/users/fan-options').set(user())).status,
    ).toBe(403);
    expect(
      (
        await t
          .api()
          .post('/rest/users/fans')
          .set(user())
          .send({ name: 'A', surname: 'B' })
      ).status,
    ).toBe(403);
  });

  it('GET /users/fan-options: players, signed-in users and people written down; never the staff without a player, the blocked or a deleted account', async () => {
    const userId = await person({
      name: 'Marija',
      surname: 'Brice',
      roles: [await roleId('USER')],
    });
    const staff = await person({
      name: 'Mod',
      surname: 'Only',
      roles: [await roleId('MODERATOR')],
    });
    const blocked = await person({
      name: 'Bad',
      surname: 'Actor',
      roles: [await roleId('USER')],
      blockedAt: new Date(),
    });
    const written = await person({ name: 'Inga', surname: 'Vilka' });
    // A deleted account (S8.20) has no name left
    const deleted = await person({ name: '', surname: '' });
    const rows = await options();
    expect(rows.find(r => r.userId === written)).toMatchObject({
      kind: 'fan',
      label: 'Inga Vilka',
    });
    expect(rows.some(r => r.userId === deleted)).toBe(false);
    expect(rows.find(r => r.userId === watcher.userId)).toMatchObject({
      kind: 'player',
      playerId: watcher.id,
    });
    expect(rows.find(r => r.userId === userId)).toMatchObject({
      kind: 'user',
      label: 'Marija Brice',
      playerId: null,
    });
    expect(rows.some(r => r.userId === staff || r.userId === blocked)).toBe(
      false,
    );
    expect(JSON.stringify(rows)).not.toContain('@');
  });

  it('keeps the fans and names them for the answer; the profile gets no mark', async () => {
    const userId = await person({
      name: 'Ilze',
      surname: 'Kalna',
      roles: [await roleId('USER')],
    });
    const res = await post({
      fanIds: [watcher.userId, userId],
      storyAuthorId: userId,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data.fanIds).toEqual([watcher.userId, userId]);
    expect(res.body.data.fans).toEqual([
      { userId: watcher.userId, name: 'Test S.', playerId: watcher.id },
      { userId, name: 'Ilze Kalna', playerId: null },
    ]);
    // The author of the story is a fan of this very game
    expect(res.body.data.storyAuthorFan).toBe(true);
    const stored = await t
      .model('User')
      .findById(new Types.UUID(userId))
      .lean<any>();
    expect(stored.fanSince).toBeUndefined();
  });

  it('the public sees the fans of a published game, never a hidden surname', async () => {
    const fan = (await newFan('Rasma', 'Liepa')).body.data as Option;
    await t
      .model('User')
      .updateOne({ _id: new Types.UUID(fan.userId) }, { surnameHidden: true });
    const created = await postGame(
      t,
      gameBody(ids, {
        number: ++counter,
        status: 'published',
        fanIds: [fan.userId],
      }),
    );
    expect(created.body.data.status).toBe('published');
    const shown = await t.api().get(`/rest/games/${created.body.data.id}`);
    expect(shown.body.data.fans).toEqual([
      { name: 'Rasma L.', playerId: null },
    ]);
    expect(JSON.stringify(shown.body.data)).not.toContain('Liepa');
    expect(JSON.stringify(shown.body.data)).not.toContain(fan.userId);
  });

  it('Recent: a fan of a published game in the last six months', async () => {
    const fresh = (await newFan('Recent', 'Fan')).body.data as Option;
    const old = (await newFan('Old', 'Fan')).body.data as Option;
    const month = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const season = seasonOf(month);
    await postGame(
      t,
      gameBody(ids, {
        number: gameWeek(month),
        season,
        status: 'published',
        fanIds: [fresh.userId],
      }),
    );
    // The games of the fixtures are of 2024: long ago
    await postGame(
      t,
      gameBody(ids, {
        number: ++counter,
        status: 'published',
        fanIds: [old.userId],
      }),
    );
    const rows = await options();
    expect(rows.find(r => r.userId === fresh.userId)?.recent).toBe(true);
    expect(rows.find(r => r.userId === old.userId)?.recent).toBe(false);
  });

  it('a fan counts for nothing: the metadata are as without him', async () => {
    const plain = (await post({})).body.data;
    const watched = (await post({ fanIds: [watcher.userId] })).body.data;
    expect(watched.metadata).toEqual(plain.metadata);
  });

  it('refuses a player of the squads, a staff account, a blocked and an unknown account', async () => {
    const squad = await userOfPlayer(ids[0]);
    const staff = await person({
      name: 'Ed',
      surname: 'Itor',
      roles: [await roleId('EDITOR')],
    });
    const blocked = await person({
      name: 'Gone',
      surname: 'Away',
      blockedAt: new Date(),
    });
    for (const id of [
      squad,
      staff,
      blocked,
      '0b0e2a52-5d7e-4d5e-9a3c-2f1d6b7c8e90',
    ]) {
      const res = await post({ fanIds: [id] });
      expect(res.status, id).toBe(400);
    }
  });

  it('a save without fans keeps them, an empty list takes them away', async () => {
    const created = (await post({ fanIds: [watcher.userId] })).body.data;
    const kept = await patch(created, { description: 'Rain.' });
    expect(kept.status, JSON.stringify(kept.body)).toBe(200);
    expect(kept.body.data.fanIds).toEqual([watcher.userId]);
    const cleared = await patch(created, { fanIds: [] });
    expect(cleared.body.data.fans).toEqual([]);
  });

  it('the games as a fan are counted from the published games: in the card and on the player', async () => {
    const before = (
      await t.api().get(`/rest/users/${watcher.userId}`).set(admin())
    ).body.data.fanGames as number;
    // A draft does not count
    expect((await post({ fanIds: [watcher.userId] })).status).toBe(201);
    for (let i = 0; i < 2; i++) {
      await postGame(
        t,
        gameBody(ids, {
          number: ++counter,
          status: 'published',
          fanIds: [watcher.userId],
        }),
      );
    }
    const card = await t
      .api()
      .get(`/rest/users/${watcher.userId}`)
      .set(admin());
    expect(card.body.data.fanGames).toBe(before + 2);
    expect(card.body.data.fanSince).toBeUndefined();

    const players = await t.api().get('/rest/players');
    const shown = (players.body.data as any[]).find(p => p.id === watcher.id);
    expect(shown.fanGames.career).toBe(before + 2);
    expect(shown.fanGames.seasons['2024']).toBeGreaterThanOrEqual(2);
    const other = (players.body.data as any[]).find(p => p.id === ids[0]);
    expect(other.fanGames).toBeUndefined();
  });

  it('a published game taken back by its checker no longer counts', async () => {
    const card = async () =>
      (await t.api().get(`/rest/users/${watcher.userId}`).set(admin())).body
        .data.fanGames as number;
    const before = await card();
    const game = (
      await postGame(
        t,
        gameBody(ids, {
          number: ++counter,
          status: 'published',
          fanIds: [watcher.userId],
        }),
      )
    ).body.data;
    expect(await card()).toBe(before + 1);
    const back = await t
      .api()
      .delete(`/rest/games/${game.id}/confirm`)
      .set({ Authorization: moderator(t) });
    expect(back.status, JSON.stringify(back.body)).toBe(200);
    expect(back.body.data.status).not.toBe('published');
    expect(await card()).toBe(before);
  });

  it('GET /users/top-fans: the best fans over the career or in a season, public names only', async () => {
    const top = (fan: Option) => fan;
    const ann = top((await newFan('Anna', 'Topfan')).body.data);
    const bob = top((await newFan('Bob', 'Topfan')).body.data);
    for (const fanIds of [
      [ann.userId, bob.userId],
      [ann.userId],
      [ann.userId],
    ]) {
      await postGame(
        t,
        gameBody(ids, { number: ++counter, status: 'published', fanIds }),
      );
    }
    // Drafts do not count
    await post({ fanIds: [bob.userId] });

    const career = await t.api().get('/rest/users/top-fans?limit=100');
    expect(career.status, JSON.stringify(career.body)).toBe(200);
    const rows = career.body.data as {
      userId: string;
      name: string;
      games: number;
    }[];
    const place = (id: string) => rows.findIndex(r => r.userId === id);
    expect(rows[place(ann.userId)]).toMatchObject({
      name: 'Anna Topfan',
      games: 3,
    });
    expect(rows[place(bob.userId)]).toMatchObject({
      name: 'Bob Topfan',
      games: 1,
    });
    expect(place(ann.userId)).toBeLessThan(place(bob.userId));
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i - 1].games).toBeGreaterThanOrEqual(rows[i].games);
    }

    const one = await t.api().get('/rest/users/top-fans?limit=1');
    expect(one.body.data).toHaveLength(1);
    const season = await t.api().get('/rest/users/top-fans?season=1999');
    expect(season.body.data).toEqual([]);
    const inSeason = await t
      .api()
      .get('/rest/users/top-fans?season=2024&limit=100');
    expect(
      (inSeason.body.data as { userId: string }[]).some(
        r => r.userId === ann.userId,
      ),
    ).toBe(true);
    expect((await t.api().get('/rest/users/top-fans?limit=0')).status).toBe(
      400,
    );
  });

  it('a comment carries no mark of a fan: the site does not keep track of who comments', async () => {
    const userDoc = await t
      .model('User')
      .findOne({ name: 'User' })
      .lean<{ _id: unknown }>();
    const game = (
      await postGame(
        t,
        gameBody(ids, {
          number: ++counter,
          status: 'published',
          fanIds: [String(userDoc!._id)],
        }),
      )
    ).body.data;
    const sent = await t
      .api()
      .post('/rest/comments')
      .set(user())
      .send({ gameId: game.id, text: 'Great game!' });
    expect(sent.status, JSON.stringify(sent.body)).toBe(201);
    await t
      .model('Comment')
      .updateOne({ _id: sent.body.data.id }, { $set: { status: 'approved' } });
    const list = await t.api().get(`/rest/comments?gameId=${game.id}`);
    expect(list.body.data[0].fan).toBeUndefined();
  });
});
