// Input and public answers (S13.7): what a visitor sees of a game, the limits of the input, the log.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { FileLoggerService } from '../../src/shared/services/logger.service';
import {
  bearer,
  createPlayers,
  gameBody,
  lockGame,
  moderator,
  postGame,
  TEAM_WHITE,
} from '../helpers/fixtures';
import { createTestApp, TestApp, USER_EMAIL } from '../helpers/test-app';

describe('API: input and public answers', () => {
  let t: TestApp;
  let ids: [string, string];
  let userId: string;
  let gameId: string;
  let counter = 0;

  const user = () => `Bearer ${t.userToken}`;
  const saveGame = (overrides: Record<string, unknown> = {}) =>
    postGame(t, gameBody(ids, { number: ++counter, ...overrides }));

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
    const account = await t.model('User').findOne({ email: USER_EMAIL });
    userId = String(account!._id);
    const saved = await saveGame({
      fanIds: [userId],
      storyAuthorId: userId,
      staffNote: 'Only for the staff',
      description: 'It rained.',
    });
    expect(saved.body.data.status).toBe('published');
    gameId = saved.body.data.id;
    // A field nobody has decided to publish
    await t
      .model('Game')
      .collection.updateOne({ number: counter }, { $set: { secret: 'x' } });
  });
  afterAll(() => t.close());

  describe('a public game is a list of allowed fields', () => {
    const PUBLIC = [
      'description',
      'events',
      'fans',
      'halfTimeAfter',
      'id',
      'kornatovskyLink',
      'kornatovskyNote',
      'metadata',
      'number',
      'playedAt',
      'season',
      'statistics',
      'status',
      'storyAuthor',
      'storyAuthorFan',
      'teams',
    ];

    it.each([
      ['a guest', () => undefined],
      ['a plain user', user],
    ])('%s sees these fields only, one game and the list', async (_n, who) => {
      const get = (path: string) => {
        const req = t.api().get(path);
        const token = who();
        return token ? req.set('Authorization', token) : req;
      };
      const one = (await get(`/rest/games/${gameId}`)).body.data;
      const list = (await get('/rest/games?season=2024')).body.data;
      const listed = list.find((g: { id: string }) => g.id === gameId);

      for (const game of [one, listed]) {
        expect(Object.keys(game).sort()).toEqual(PUBLIC);
        // No id of an account under any name
        expect(JSON.stringify(game)).not.toContain(userId);
        expect(game.storyAuthor).toBe('User');
        expect(game.storyAuthorFan).toBe(true);
        expect(game.fans).toEqual([{ name: 'User', playerId: null }]);
      }
    });

    it('the order of the goals and the tags are public when the game has them', async () => {
      const tagId = '64b7f0f0f0f0f0f0f0f0cc01';
      const events = [
        {
          n: 1,
          kind: 'goal',
          teamId: TEAM_WHITE.id,
          authorId: ids[0],
          assistIds: [],
        },
      ];
      const { id } = (await saveGame()).body.data;
      const model = t.model('Game');
      await model.updateOne({ _id: id }, { $set: { events, tagIds: [tagId] } });

      const game = (await t.api().get(`/rest/games/${id}`)).body.data;
      expect(game.events).toEqual(events);
      expect(game.tagIds).toEqual([tagId]);
    });

    it('the staff sees the whole game as before', async () => {
      const res = await t
        .api()
        .get(`/rest/games/${gameId}`)
        .set('Authorization', moderator(t));

      expect(res.body.data).toMatchObject({
        fanIds: [userId],
        fans: [{ userId, name: 'User', playerId: null }],
        storyAuthorId: userId,
        staffNote: 'Only for the staff',
        version: expect.any(Number),
        editors: expect.any(Array),
        confirmations: expect.any(Array),
      });
    });
  });

  it.each(['-1', '0', '101', '1.5'])(
    'charts: limit=%s answers 400',
    async limit => {
      for (const system of ['total-points', 'ancient']) {
        const res = await t
          .api()
          .get('/rest/charts/top-players')
          .query({ system, season: 2024, limit });
        expect(res.status, system).toBe(400);
      }
    },
  );

  it.each(['1', '100'])('charts: limit=%s is fine', async limit => {
    const res = await t
      .api()
      .get('/rest/charts/top-players')
      .query({ system: 'ancient', season: 2024, limit });
    expect(res.status).toBe(200);
  });

  describe('POST /roles checks the body', () => {
    const post = (body: object) =>
      t.api().post('/rest/roles').set('Authorization', bearer(t)).send(body);

    it.each([
      ['no name', {}],
      ['an unknown role', { name: 'OWNER' }],
      ['an object for a name', { name: { $ne: null } }],
      ['a long description', { name: 'QA', description: 'x'.repeat(501) }],
    ])('%s answers 400 with the issues', async (_name, body) => {
      const res = await post(body);
      expect(res.status).toBe(400);
      expect(res.body.error.issues.length).toBeGreaterThan(0);
    });

    it('a known role is saved, an unknown field is dropped', async () => {
      const res = await post({ name: 'QA', description: 'Tests', removals: 9 });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      const stored = await t
        .model('Role')
        .findOne({ name: 'QA' })
        .select('+removals')
        .lean<{ description: string; removals?: number }>();
      expect(stored).toMatchObject({ description: 'Tests' });
      expect(stored!.removals).toBeUndefined();
    });
  });

  it('the log has the season and the number of a game, never its body', async () => {
    const info = vi.spyOn(FileLoggerService.prototype, 'info');
    try {
      const created = await saveGame({
        status: 'draft',
        staffNote: 'A private note',
      });
      const { id, number } = created.body.data;
      await lockGame(t, id);
      const saved = await t
        .api()
        .patch(`/rest/games/${id}`)
        .set('Authorization', bearer(t))
        .send({
          ...gameBody(ids, { number, status: 'draft' }),
          staffNote: 'A private note',
          id,
        });
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);

      const said = (message: string) =>
        info.mock.calls.filter(([m]) => m === message).map(c => c[1]);
      const where = { season: 2024, number };
      expect(said('Create game')).toEqual([where]);
      expect(said('Calculate game metadata')).toEqual([where, where]);
      expect(JSON.stringify(info.mock.calls)).not.toContain('A private note');
    } finally {
      info.mockRestore();
    }
  });
});
