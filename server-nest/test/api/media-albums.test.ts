// The albums of the admin: files by games, else by days, else by seasons (S15.32).
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { MediaAlbum, MediaAlbums } from '@sfl/schemas';

import {
  bearer,
  createPlayers,
  gameBody,
  moderator,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: GET /media/albums', () => {
  let t: TestApp;
  let players: [string, string];
  let tagId: string;
  const game: Record<string, string> = {};

  /** Straight to the base: the pictures themselves do not matter here. */
  const add = async (fields: object, count = 1) => {
    const made = await t.model('Media').create(
      Array.from({ length: count }, () => ({
        file: `${new Types.ObjectId()}.jpg`,
        hash: String(new Types.ObjectId()),
        ...fields,
      })),
    );
    return made.map(m => String(m._id));
  };
  const get = async (query: object = {}): Promise<MediaAlbums> => {
    const res = await t
      .api()
      .get('/rest/media/albums')
      .query(query)
      .set({ Authorization: moderator(t) });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body.data;
  };
  const keys = async (query: object = {}) =>
    (await get(query)).albums.map(a => a.key);
  const one = async (key: string, query: object = {}): Promise<MediaAlbum> =>
    (await get(query)).albums.find(a => a.key === key)!;

  beforeAll(async () => {
    t = await createTestApp();
    players = (await createPlayers(t, 2)).map(p => p.id) as [string, string];
    const tag = await t.model('Tag').create({ label: 'rain', names: ['rain'] });
    tagId = String(tag._id);
    for (const [name, number, season, playedAt, status] of [
      ['old', 5, 2012, '2011-11-26', 'published'],
      ['fresh', 7, 2026, '2025-12-13', 'published'],
      ['draft', 8, 2026, '2025-12-20', 'draft'],
    ] as const) {
      const made = await t.model('Game').create({
        ...gameBody(players, { number, season }),
        playedAt: new Date(playedAt),
        status,
        metadata: {
          scoreFirstDraft: 2,
          scoreSecondDraft: 1,
          captainFirstDraft: players[0],
          players: { heavy: true },
        },
      });
      game[name] = String(made._id);
    }
    const of = (name: string, season: number) => ({
      gameId: new Types.ObjectId(game[name]),
      season,
    });
    // An old photo of a messenger: no day in it, so its own order is the day it was added
    await add({ ...of('old', 2012), createdAt: new Date('2026-01-10') }, 10);
    await add({ ...of('old', 2012), kind: 'video', status: 'hidden' });
    await add({ ...of('fresh', 2026), tagIds: [new Types.ObjectId(tagId)] }, 2);
    await add({
      ...of('fresh', 2026),
      playerIds: [new Types.ObjectId(players[0])],
    });
    await add(of('draft', 2026));
    const party = { season: 2026, takenAt: new Date('2026-07-12T21:30:00Z') };
    await add({ ...party, at: party.takenAt }, 3);
    await add({ season: 2026 }, 2);
    await add({ season: null });
  });
  afterAll(() => t.close());

  it('the fresh first by the day of the game, not of the upload; the unknown year is the last', async () => {
    const fresh = [
      'day:2026-07-12',
      `game:${game.draft}`,
      `game:${game.fresh}`,
      'season:2026',
      `game:${game.old}`,
      'unknown',
    ];
    expect(await keys()).toEqual(fresh);
    expect(await keys({ sort: 'old' })).toEqual([
      `game:${game.old}`,
      'season:2026',
      `game:${game.fresh}`,
      `game:${game.draft}`,
      'day:2026-07-12',
      'unknown',
    ]);
  });

  it('lately added first', async () => {
    const [id] = await add({
      season: 2015,
      takenAt: new Date('2015-05-02'),
      createdAt: new Date(Date.now() + 60_000),
    });
    expect((await keys({ sort: 'added' }))[0]).toBe('day:2015-05-02');
    await t.model('Media').deleteOne({ _id: id });
  });

  it('tells the score, the captains, the counts and the first files, not the whole game', async () => {
    const album = await one(`game:${game.old}`);
    expect(album).toMatchObject({
      gameId: game.old,
      season: 2012,
      day: '2011-11-26',
      photos: 10,
      videos: 1,
      hidden: 1,
      untagged: 11,
      game: {
        number: 5,
        status: 'published',
        metadata: { scoreFirstDraft: 2, scoreSecondDraft: 1 },
        statistics: [
          { playerId: players[0], isCaptain: true },
          { playerId: players[1], isCaptain: true },
        ],
      },
    });
    expect(album.ids).toHaveLength(11);
    expect(album.items.map(m => m.id)).toEqual(album.ids.slice(0, 8));
    expect(album.items[0]).toMatchObject({ gameNumber: 5 });
    // The files of a draft and the hidden ones open by the key
    expect(album.items[0].key).toBeTruthy();
    expect(JSON.stringify(album)).not.toContain('heavy');
    expect(await one('day:2026-07-12')).toMatchObject({
      game: null,
      gameId: null,
      day: '2026-07-12',
      photos: 3,
    });
    expect(await one('unknown')).toMatchObject({ season: null, day: null });
  });

  it('the files stand in the order of the album (S15.24)', async () => {
    const { ids } = await one(`game:${game.fresh}`);
    await t.model('Media').updateOne({ _id: ids[2] }, { $set: { place: 1 } });
    expect((await one(`game:${game.fresh}`)).ids).toEqual([
      ids[2],
      ids[0],
      ids[1],
    ]);
    await t.model('Media').updateOne({ _id: ids[2] }, { $unset: { place: 1 } });
  });

  it('filters: the counts and the files are of what fits', async () => {
    const fresh = `game:${game.fresh}`;
    expect(await keys({ tagIds: tagId })).toEqual([fresh]);
    expect(await one(fresh, { tagIds: tagId })).toMatchObject({ photos: 2 });
    expect(await keys({ playerIds: players[0] })).toEqual([fresh]);
    expect(await keys({ status: 'hidden' })).toEqual([`game:${game.old}`]);
    expect(await keys({ kind: 'video' })).toEqual([`game:${game.old}`]);
    expect(await one(fresh, { untagged: true })).toMatchObject({ photos: 1 });
    expect(await keys({ season: 2012 })).toEqual([`game:${game.old}`]);
    expect(await keys({ season: 'unknown' })).toEqual(['unknown']);
    expect(await keys({ season: 2026, gameNumber: 7 })).toEqual([fresh]);
    expect(await keys({ noGame: true })).toEqual([
      'day:2026-07-12',
      'season:2026',
      'unknown',
    ]);
    expect(await keys({ noGame: false })).toEqual([
      `game:${game.draft}`,
      fresh,
      `game:${game.old}`,
    ]);
  });

  it('from and to are days of games and of photos, both included', async () => {
    expect(await keys({ from: '2025-12-20' })).toEqual([
      'day:2026-07-12',
      `game:${game.draft}`,
    ]);
    expect(await keys({ from: '2025-12-13', to: '2025-12-13' })).toEqual([
      `game:${game.fresh}`,
    ]);
    expect(await keys({ from: '2026-07-12', to: '2026-07-12' })).toEqual([
      'day:2026-07-12',
    ]);
    expect(await keys({ to: '2011-12-31' })).toEqual([`game:${game.old}`]);
    expect(await get({ to: '2010-01-01' })).toEqual({
      total: 0,
      files: 0,
      albums: [],
    });
  });

  it('comes by pages and tells how much there is', async () => {
    const all = await keys();
    const page = await get({ limit: 2, offset: 2 });
    expect(page.albums.map(a => a.key)).toEqual(all.slice(2, 4));
    expect(page).toMatchObject({ total: 6, files: 21 });
  });

  it.each([
    [{ from: '2026-02-31' }],
    [{ to: 'yesterday' }],
    [{ limit: 51 }],
    [{ sort: 'best' }],
  ])('%o is a 400', async query => {
    const res = await t
      .api()
      .get('/rest/media/albums')
      .query(query)
      .set({ Authorization: bearer(t) });
    expect(res.status).toBe(400);
  });

  it('GET /media gives the rest of an album: of a day, or of a season without a day', async () => {
    const files = async (query: object) => {
      const res = await t
        .api()
        .get('/rest/media')
        .query({ all: true, sort: 'old', ...query })
        .set({ Authorization: moderator(t) });
      return (res.body.data as { id: string }[]).map(m => m.id);
    };
    const day = { from: '2026-07-12', to: '2026-07-12', noGame: true };
    expect(await files(day)).toEqual((await one('day:2026-07-12')).ids);
    const undated = { noGame: true, undated: true };
    expect(await files({ ...undated, season: 2026 })).toEqual(
      (await one('season:2026')).ids,
    );
    expect(await files({ ...undated, season: 'unknown' })).toEqual(
      (await one('unknown')).ids,
    );
  });
});
