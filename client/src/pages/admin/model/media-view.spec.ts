import type { MediaAlbum } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import {
  albumQuery,
  chipsOf,
  EVERYTHING,
  type MediaView,
  readGame,
  readView,
  toQuery,
  wholeYear,
  writeView,
  yearOf,
} from './media-view';

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);

describe('the view of the archive of photos (S15.32)', () => {
  it('goes to the address and comes back the same', () => {
    const view: MediaView = {
      season: 2027,
      game: 43,
      of: 'games',
      kind: 'video',
      show: 'untagged',
      players: [A],
      tags: [A, B],
      match: 'any',
      from: '2026-09-01',
      to: '2026-10-01',
      sort: 'old',
    };
    expect(readView(writeView(view))).toEqual(view);
    // The usual view leaves the address empty
    expect(Object.values(writeView(EVERYTHING)).filter(Boolean)).toEqual([]);
    expect(readView({})).toEqual(EVERYTHING);
  });

  it('an address that makes no sense shows everything', () => {
    expect(
      readView({
        season: 'old',
        game: '-1',
        of: 'x',
        kind: 'gif',
        players: 'me',
        from: '2026-02-31',
        to: 'now',
        sort: 'best',
      }),
    ).toEqual(EVERYTHING);
  });

  it('asks the server only for what is chosen', () => {
    expect(toQuery(EVERYTHING)).toEqual({ sort: 'new' });
    expect(
      toQuery({ ...EVERYTHING, of: 'games', show: 'hidden', game: 3 }),
    ).toEqual({ sort: 'new', noGame: false, status: 'hidden', gameNumber: 3 });
  });

  it('a year is its first and last day', () => {
    const year = { ...EVERYTHING, ...wholeYear(2019) };
    expect(yearOf(year)).toBe(2019);
    expect(yearOf({ ...year, to: '2019-06-01' })).toBeNull();
    expect(yearOf(EVERYTHING)).toBeNull();
    const names = { player: () => 'Falcon', tag: () => 'rain' };
    expect(chipsOf(year, names).map(c => c.label)).toEqual(['Year 2019']);
    expect(
      chipsOf({ ...EVERYTHING, from: '2019-06-01', tags: [A] }, names),
    ).toEqual([
      { id: 'from', label: 'From 1 June 2019', off: { from: null } },
      { id: `tag:${A}`, label: '#rain', off: { tags: [] } },
    ]);
  });

  it('a game is written alone or with its season', () => {
    expect(readGame('43')).toEqual({ game: 43 });
    expect(readGame('26-27 43')).toEqual({ season: 2027, game: 43 });
    expect(readGame('26-27')).toEqual({ season: 2027, game: null });
    expect(readGame(' ')).toEqual({ game: null });
    expect(readGame('rain')).toBeNull();
  });

  it('opens the whole album of a game, a day, a season without days', () => {
    const album = (over: Partial<MediaAlbum>) =>
      albumQuery({
        gameId: null,
        day: null,
        season: null,
        ...over,
      } as MediaAlbum);
    const all = { all: true, sort: 'old' };
    expect(album({ gameId: 'g', day: '2026-01-03', season: 2026 })).toEqual({
      ...all,
      gameId: 'g',
    });
    expect(album({ day: '2026-07-12', season: 2026 })).toEqual({
      ...all,
      noGame: true,
      from: '2026-07-12',
      to: '2026-07-12',
    });
    expect(album({ season: 2026 })).toMatchObject({
      undated: true,
      season: 2026,
    });
    expect(album({})).toMatchObject({ undated: true, season: 'unknown' });
  });
});
