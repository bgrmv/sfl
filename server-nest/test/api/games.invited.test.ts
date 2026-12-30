// The invited players of a friendly game (S10.229, GLOSSARY: Приглашённый игрок).
import { invitedRowId } from '@sfl/domain';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  gameBody,
  lockGame,
  postGame,
} from '../helpers/fixtures';
import { mergeUsers } from 'src/entities/users/merge-users';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: the invited players of a friendly game', () => {
  let t: TestApp;
  let ids: [string, string];
  let guest: { id: string; userId: string };
  let day = 10;

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
    guest = await newPerson('Oskars', 'Kalns');
  });
  afterAll(() => t.close());

  const person = async (fields: Record<string, unknown>) => {
    const userId = String(
      (await t.model('User').create({ roles: [], ...fields }))._id,
    );
    return { id: invitedRowId(userId), userId };
  };
  const newPerson = async (name: string, surname: string) => {
    const res = await t
      .api()
      .post('/rest/users/fans')
      .set('Authorization', bearer(t))
      .send({ name, surname });
    const { userId } = res.body.data as { userId: string };
    return { id: invitedRowId(userId), userId };
  };
  const body = (over: Record<string, unknown> = {}, second = guest.id) => {
    // The Saturdays (12, 19, 26 December) belong to the league (S10.231)
    day += (day + 1) % 7 === 5 ? 2 : 1;
    const at = `2026-12-${day}`;
    const base = gameBody([ids[0], second], {
      kind: 'friendly',
      season: 2027,
      number: Number(at.replaceAll('-', '')),
      playedAt: `${at}T10:00:00.000Z`,
      status: 'draft',
      invited: [guest],
      ...over,
    });
    return {
      ...base,
      statistics: base.statistics.map((s, i) => ({
        ...s,
        position: null,
        isMVP: i === 1,
      })),
    };
  };
  const post = (b: object) =>
    t.api().post('/rest/games').set('Authorization', bearer(t)).send(b);
  const publish = async (b: object) => {
    const made = await post(b);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const { id } = made.body.data;
    const done = await t
      .api()
      .post(`/rest/games/${id}/confirm`)
      .set('Authorization', bearer(t));
    expect(done.status, JSON.stringify(done.body)).toBe(201);
    return done.body.data as Record<string, any>;
  };
  const read = async (number: number) =>
    (
      await t
        .api()
        .get(`/rest/games?season=2027&kind=friendly&number=${number}`)
    ).body.data[0] as Record<string, any>;

  it('he is the captain, scores and is MVP; a visitor sees the name, never the account', async () => {
    const game = await publish(body());
    expect(game.invited).toEqual([
      { ...guest, name: 'Oskars Kalns', playerId: null },
    ]);
    const seen = await read(game.number);
    expect(seen.invited).toEqual([
      { id: guest.id, name: 'Oskars Kalns', playerId: null },
    ]);
    expect(JSON.stringify(seen)).not.toContain(guest.userId);
    expect(
      seen.statistics.find((s: any) => s.playerId === guest.id),
    ).toMatchObject({ isCaptain: true, isMVP: true });
  });

  it('is no player of the league anywhere', async () => {
    for (const path of [
      '/players',
      '/stats/players',
      '/stats/players?drafts=1',
      '/users/top-fans',
      '/charts/top-players?system=total-points&season=2027',
    ]) {
      const res = await t
        .api()
        .get(`/rest${path}`)
        .set('Authorization', bearer(t));
      expect(res.status, path).toBe(200);
      const text = JSON.stringify(res.body);
      expect(text, path).not.toContain(guest.id);
      expect(text, path).not.toContain('Kalns');
    }
  });

  it('a hidden surname is not shown to a visitor', async () => {
    const shy = await newPerson('Rasma', 'Liepa');
    await t
      .model('User')
      .updateOne({ _id: new Types.UUID(shy.userId) }, { surnameHidden: true });
    const game = await publish(body({ invited: [shy] }, shy.id));
    const seen = await read(game.number);
    expect(seen.invited[0].name).toBe('Rasma L.');
    expect(JSON.stringify(seen)).not.toContain('Liepa');
  });

  it('a game of the league takes no invited player', async () => {
    const league = gameBody(ids, { season: 2026, number: 5 });
    expect((await post({ ...league, invited: [guest] })).status).toBe(400);
    expect((await postGame(t, league)).status).toBe(201);
  });

  it('refuses a stranger, a player, the staff, a blocked person and a wrong id', async () => {
    const player = String(
      (await t.model('Player').findById(ids[1]).lean<{ user: unknown }>())!
        .user,
    );
    const role = await t.model('Role').findOne({ name: 'MODERATOR' }).lean();
    const nobody = '11111111-1111-4111-8111-111111111111';
    const cases: [string, { id: string; userId: string }][] = [
      ['a stranger', { id: invitedRowId(nobody), userId: nobody }],
      ['a player', { id: invitedRowId(player), userId: player }],
      [
        'the staff',
        await person({ name: 'Mod', surname: 'Only', roles: [role!._id] }),
      ],
      [
        'blocked',
        await person({ name: 'Bad', surname: 'Actor', blockedAt: new Date() }),
      ],
      ['another id', { id: ids[1], userId: guest.userId }],
    ];
    for (const [who, one] of cases) {
      const res = await post(body({ invited: [one] }, one.id));
      expect(res.status, who).toBe(400);
    }
    // In the squad without being invited
    expect((await post(body({ invited: [] }))).status).toBe(400);
    // Twice, and a fan of the game he plays
    expect((await post(body({ invited: [guest, guest] }))).status).toBe(400);
    expect((await post(body({ fanIds: [guest.userId] }))).status).toBe(400);
  });

  it('who joined the league since keeps his old games: a link, no numbers', async () => {
    const neighbour = await newPerson('Juris', 'Celms');
    const game = await publish(body({ invited: [neighbour] }, neighbour.id));
    const player = await t.model('Player').create({
      user: new Types.UUID(neighbour.userId),
    });
    const seen = await read(game.number);
    expect(seen.invited).toEqual([
      { id: neighbour.id, name: 'Juris Celms', playerId: String(player._id) },
    ]);
    const stats = await t.api().get(`/rest/players/${String(player._id)}`);
    expect(stats.body.data.metadata?.byCareer?.totalGames ?? 0).toBe(0);

    // The game is still corrected, though a player is invited to no new one
    await lockGame(t, game.id);
    const { statistics } = body({ invited: [neighbour] }, neighbour.id);
    const put = await t
      .api()
      .put(`/rest/games/${game.id}`)
      .set('Authorization', bearer(t))
      .send({
        ...body({ invited: [neighbour] }, neighbour.id),
        number: game.number,
        playedAt: game.playedAt,
        status: 'published',
        statistics,
        description: 'Snow',
      });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    expect(
      (await post(body({ invited: [neighbour] }, neighbour.id))).status,
    ).toBe(400);
  });

  it('two accounts of one person become one, his rows stay', async () => {
    const twin = await newPerson('Oskar', 'Kalnins');
    const game = await publish(body({ invited: [twin] }, twin.id));
    await mergeUsers(t.model('User').db as never, twin.userId, guest.userId);
    const seen = await read(game.number);
    expect(seen.invited).toEqual([
      { id: twin.id, name: 'Oskars Kalns', playerId: null },
    ]);
  });
});
