import type { MediaDTO } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { alsoOn, readFilter, toQuery, writeFilter } from './album-filter';

const ID: Record<string, string> = { rain: 't1' };
const tagId = (slug: string) => ID[slug];

describe('the filter of the album in the address', () => {
  it('goes to the address and back the same; the usual is not written', () => {
    const params = {
      season: '2026',
      game: 'none',
      kind: 'video',
      players: 'p1,p2',
      tags: 'rain',
      match: 'any',
      sort: 'old',
    };
    expect(writeFilter(readFilter(params))).toEqual({ ...params, open: null });
    expect(Object.values(writeFilter(readFilter({})))).toEqual(
      Array(8).fill(null),
    );
  });

  it('nonsense in the address is no filter', () => {
    expect(
      readFilter({ season: 'x', kind: 'gif', match: 'z', players: ',,p1,p1' }),
    ).toMatchObject({
      season: null,
      kind: null,
      match: 'all',
      players: ['p1'],
    });
    expect(readFilter({ season: 'unknown' }).season).toBe('unknown');
  });

  it('becomes the question to the server', () => {
    expect(
      toQuery(readFilter({ season: '2026', tags: 'rain', game: 'g1' }), tagId),
    ).toEqual({ season: 2026, gameId: 'g1', tagIds: ['t1'], sort: 'new' });
    expect(toQuery(readFilter({ game: 'none' }), tagId)).toEqual({
      noGame: true,
      sort: 'new',
    });
  });

  it('an unknown tag finds nothing, but does not spoil "any of them"', () => {
    expect(toQuery(readFilter({ tags: 'nope' }), tagId)).toBeNull();
    expect(
      toQuery(readFilter({ tags: 'nope', match: 'any' }), tagId),
    ).toBeNull();
    expect(
      toQuery(readFilter({ tags: 'nope,rain', match: 'any' }), tagId),
    ).toMatchObject({ tagIds: ['t1'], match: 'any' });
  });

  it('tells who else is often there, without the chosen', () => {
    const on = (...playerIds: string[]) => ({ playerIds }) as MediaDTO;
    expect(
      alsoOn([on('a', 'b'), on('a', 'c', 'b'), on('b')], 'playerIds', ['a']),
    ).toEqual(['b', 'c']);
  });
});
