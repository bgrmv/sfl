// Tags (S14.2, ADR 0033): many to many by ids kept in games, players and photos.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  bearer,
  createPlayers,
  gameBody,
  isSuccess,
  lockGame,
  moderator,
  postGame,
} from '../helpers/fixtures';
import { picture } from '../helpers/pictures';
import { createTestApp, TestApp } from '../helpers/test-app';

interface Tag {
  id: string;
  label: string;
  slug: string;
  aliases: string[];
  counts: { games: number; players: number; media: number };
}

describe('API: tags', () => {
  let t: TestApp;
  let ids: [string, string];
  let counter = 0;

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
  });
  afterAll(() => t.close());

  const mod = () => ({ Authorization: moderator(t) });
  const admin = () => ({ Authorization: bearer(t) });

  const game = async (status: 'draft' | 'published' = 'published') =>
    (await postGame(t, gameBody(ids, { number: ++counter, status }))).body
      .data as { id: string; version: number };
  const put = (
    kind: 'games' | 'players' | 'media',
    id: string,
    labels: string[],
  ) => t.api().put(`/rest/${kind}/${id}/tags`).set(mod()).send({ labels });
  const list = async (headers: Record<string, string> = {}) =>
    (await t.api().get('/rest/tags').set(headers)).body.data as Tag[];
  const tagOf = async (label: string, headers?: Record<string, string>) =>
    (await list(headers)).find(x => x.label === label);
  const stored = async (id: string) =>
    (await t.model('Game').findById(id).lean<any>()) as {
      tagIds?: unknown[];
      version: number;
      confirmations: unknown[];
    };

  it('the own tag of a game and of a season has a page without being stored (S15.29)', async () => {
    const shown = await game();
    const draft = await game('draft');
    const send = async (gameId: string) =>
      (
        await t
          .api()
          .post('/rest/media')
          .set(mod())
          .field('gameId', gameId)
          .attach('file', await picture(), 'a.png')
      ).body.data as { id: string; season: number };
    const photo = await send(shown.id);
    const secret = await send(draft.id);
    const { season, number } = (await t
      .model('Game')
      .findById(shown.id)
      .lean<any>()) as { season: number; number: number };
    const years = `s${String(season - 1).slice(-2)}-${String(season).slice(-2)}`;
    const open = async (slug: string) =>
      (await t.api().get(`/rest/tags/${slug}`)).body.data;

    const one = await open(`${years}-${number}`);
    expect(one.tag).toMatchObject({
      label: `${years.toUpperCase().replace('-', '/')}-${number}`,
      slug: `${years}-${number}`,
      counts: { games: 1, players: 0, media: 1 },
    });
    expect(one.games.map((g: Tag) => g.id)).toEqual([shown.id]);
    expect(one.media.map((m: Tag) => m.id)).toEqual([photo.id]);

    const whole = await open(years);
    expect(whole.games.map((g: Tag) => g.id)).toContain(shown.id);
    const photos = whole.media.map((m: Tag) => m.id);
    expect(photos).toContain(photo.id);
    expect(photos).not.toContain(secret.id);
    // A draft: even that it exists is not told
    expect(
      (await t.api().get(`/rest/tags/${years}-${number + 1}`)).status,
    ).toBe(404);
    expect((await list()).map(x => x.slug)).not.toContain(years);
  });

  it('a new name makes a tag, another spelling of it is the same tag', async () => {
    const a = await game();
    const b = await game();

    const first = await put('games', a.id, ['#Last game of the season']);
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    expect(first.body.data).toMatchObject([
      { label: 'lastGameOfTheSeason', slug: 'lastgameoftheseason' },
    ]);
    const second = await put('games', b.id, ['LastGameOfTheSeason']);
    expect(second.body.data[0].id).toBe(first.body.data[0].id);

    expect((await tagOf('lastGameOfTheSeason'))?.counts).toEqual({
      games: 2,
      players: 0,
      media: 0,
    });
  });

  it('the list replaces the tags; the same tag twice is kept once', async () => {
    const { id } = await game();
    await put('games', id, ['rain', 'derby']);
    const res = await put('games', id, ['derby', 'Derby', 'snow']);
    expect(res.body.data.map((x: Tag) => x.label)).toEqual(['derby', 'snow']);
    expect((await stored(id)).tagIds).toHaveLength(2);
  });

  it('a name that is not a tag is refused and nothing is saved', async () => {
    const { id } = await game();
    const res = await put('games', id, ['wind', 'камбэк']);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('камбэк');
    expect((await stored(id)).tagIds ?? []).toHaveLength(0);
    expect(await tagOf('wind', mod())).toBeUndefined();
  });

  it('tags do not raise the version of a game and keep its confirmations', async () => {
    const { id } = await game();
    const before = await stored(id);
    await put('games', id, ['quiet']);
    const after = await stored(id);
    expect(after.version).toBe(before.version);
    expect(after.confirmations).toHaveLength(before.confirmations.length);
  });

  it('a save of the game keeps its tags: PATCH and PUT', async () => {
    const { id } = await game('draft');
    await put('games', id, ['kept']);
    await lockGame(t, id);
    const body = gameBody(ids, { number: counter, status: 'draft' });

    const patched = await t
      .api()
      .patch(`/rest/games/${id}`)
      .set(admin())
      .send({ ...body, id });
    expect(patched.status, JSON.stringify(patched.body)).toBe(200);
    expect((await stored(id)).tagIds).toHaveLength(1);

    const replaced = await t
      .api()
      .put(`/rest/games/${id}`)
      .set(admin())
      .send(body);
    expect(replaced.status, JSON.stringify(replaced.body)).toBe(200);
    expect((await stored(id)).tagIds).toHaveLength(1);
  });

  it('a tag of a draft is not public: not in the list, not on its page', async () => {
    const { id } = await game('draft');
    await put('games', id, ['secretPlan']);

    expect(await tagOf('secretPlan')).toBeUndefined();
    expect((await tagOf('secretPlan', mod()))?.counts.games).toBe(1);
    expect((await t.api().get('/rest/tags/secretplan')).status).toBe(404);

    const open = await game();
    await put('games', open.id, ['secretPlan']);
    const page = await t.api().get('/rest/tags/secretplan');
    expect(page.status).toBe(200);
    expect(page.body.data.games.map((g: { id: string }) => g.id)).toEqual([
      open.id,
    ]);
    expect(page.body.data.tag.counts.games).toBe(1);
  });

  it('the page of a tag finds games, players and photos, with nothing private', async () => {
    const { id } = await game();
    const photo = await t
      .api()
      .post('/rest/media')
      .set(mod())
      .attach('file', await picture(), 'a.png');
    await put('games', id, ['everywhere']);
    await put('players', ids[0], ['everywhere']);
    await put('media', photo.body.data.id, ['everywhere']);

    const { data } = (await t.api().get('/rest/tags/everywhere')).body;
    expect(data.tag.counts).toEqual({ games: 1, players: 1, media: 1 });
    expect(data.games[0]).toMatchObject({
      id,
      teams: [
        { name: 'White team', color: 'WHITE', goals: 2 },
        { name: 'Red team', color: 'RED', goals: 1 },
      ],
    });
    expect(data.players[0].id).toBe(ids[0]);
    expect(data.media[0].id).toBe(photo.body.data.id);
    expect(JSON.stringify(data)).not.toMatch(
      /@sfl\.test|Secret|staffNote|createdBy|"file"/,
    );
  });

  it('a photo of a draft stays out of the page of a tag', async () => {
    const { id } = await game('draft');
    const photo = await t
      .api()
      .post('/rest/media')
      .set(mod())
      .field('gameId', id)
      .attach('file', await picture(), 'a.png');
    await put('media', photo.body.data.id, ['hiddenPhoto']);
    expect(await tagOf('hiddenPhoto')).toBeUndefined();
    expect((await t.api().get('/rest/tags/hiddenphoto')).status).toBe(404);
  });

  it('a rename keeps the links; the old name still finds the tag', async () => {
    const { id } = await game();
    const [tag] = (await put('games', id, ['turnaround'])).body.data as Tag[];

    const res = await t
      .api()
      .patch(`/rest/tags/${tag.id}`)
      .set(mod())
      .send({ label: 'come back', description: 'Down, then up' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data).toMatchObject({
      id: tag.id,
      label: 'comeBack',
      aliases: ['turnaround'],
    });

    const old = await t.api().get('/rest/tags/turnaround');
    expect(old.body.data.tag.slug).toBe('comeback');
    expect(old.body.data.games).toHaveLength(1);
    // The old name put on another game is the same tag, not a new one
    const next = await game();
    const again = await put('games', next.id, ['turnaround']);
    expect(again.body.data[0].id).toBe(tag.id);
  });

  it('a name another tag holds, as a label or an alias, is a conflict', async () => {
    const make = (label: string, aliases: string[] = []) =>
      t.api().post('/rest/tags').set(mod()).send({ label, aliases });
    const made = await make('takenOne', ['takenAlias']);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect((await make('TakenOne')).status).toBe(409);
    expect((await make('takenAlias')).status).toBe(409);
    expect((await make('free', ['takenOne'])).status).toBe(409);
  });

  it('a merge moves every link, leaves no repeats and keeps the names as aliases', async () => {
    const both = await game();
    const one = await game();
    await put('games', both.id, ['lastMatch', 'finalGame']);
    await put('games', one.id, ['lastMatch']);
    await put('players', ids[1], ['lastMatch']);
    const from = (await tagOf('lastMatch'))!;
    const into = (await tagOf('finalGame'))!;

    const res = await t
      .api()
      .post(`/rest/tags/${from.id}/merge`)
      .set(mod())
      .send({ into: into.id });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.data).toMatchObject({
      id: into.id,
      aliases: ['lastMatch'],
      counts: { games: 2, players: 1, media: 0 },
    });
    expect((await stored(both.id)).tagIds).toHaveLength(1);
    expect((await t.api().get('/rest/tags/lastmatch')).body.data.tag.id).toBe(
      into.id,
    );
  });

  it('a tag does not merge into itself or into an unknown one', async () => {
    const { id } = await game();
    const [tag] = (await put('games', id, ['alone'])).body.data as Tag[];
    const merge = (into: string) =>
      t.api().post(`/rest/tags/${tag.id}/merge`).set(mod()).send({ into });
    expect((await merge(tag.id)).status).toBe(400);
    expect((await merge('64b7f0f0f0f0f0f0f0f0ffff')).status).toBe(404);
    expect(await tagOf('alone')).toBeDefined();
  });

  it('a deleted tag leaves the records too', async () => {
    const { id } = await game();
    const [tag] = (await put('games', id, ['wrong'])).body.data as Tag[];
    const res = await t.api().delete(`/rest/tags/${tag.id}`).set(mod());
    expect(res.status).toBe(200);
    expect((await stored(id)).tagIds).toHaveLength(0);
    expect(await tagOf('wrong', mod())).toBeUndefined();
  });

  it('an unknown record answers 404 and makes no tag; over 20 tags 400', async () => {
    const res = await put('games', '64b7f0f0f0f0f0f0f0f0ffff', ['orphan']);
    expect(res.status).toBe(404);
    expect(await tagOf('orphan', mod())).toBeUndefined();

    const { id } = await game();
    const many = Array.from({ length: 21 }, (_, i) => `many${i}`);
    expect((await put('games', id, many)).status).toBe(400);
  });

  it('two people who make the same tag at once get one tag', async () => {
    const [a, b] = [await game(), await game()];
    const done = await Promise.all([
      put('games', a.id, ['atOnce']),
      put('games', b.id, ['atOnce']),
    ]);
    expect(done.map(r => r.status)).toEqual([200, 200]);
    expect((await tagOf('atOnce'))?.counts.games).toBe(2);
  });

  it('a merge that fails half-way changes nothing; a repeat of a done one is a 404', async () => {
    await put('players', ids[0], ['mergeFrom']);
    await put('players', ids[1], ['mergeInto']);
    const [from, into] = [
      await t.model('Tag').findOne({ names: 'mergefrom' }),
      await t.model('Tag').findOne({ names: 'mergeinto' }),
    ];
    const merge = () =>
      t
        .api()
        .post(`/rest/tags/${from._id}/merge`)
        .set(mod())
        .send({ into: String(into._id) });
    const broken = vi
      .spyOn(t.model('Tag'), 'deleteOne')
      .mockImplementationOnce(() => {
        throw new Error('The base is gone');
      });
    expect((await merge()).status).toBe(500);
    broken.mockRestore();
    const player = await t.model('Player').findById(ids[0]).lean();
    expect(player.tagIds.map(String)).toEqual([String(from._id)]);
    expect(await t.model('Tag').exists({ _id: from._id })).not.toBeNull();

    expect(isSuccess((await merge()).status)).toBe(true);
    expect((await merge()).status).toBe(404);
  });
});
