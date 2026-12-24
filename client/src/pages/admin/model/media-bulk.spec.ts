import { describe, expect, it } from 'vitest';
import { bulkInput, EMPTY_BULK, hasChoice, space } from './media-bulk';

describe('marks for many photos', () => {
  it('nothing chosen changes nothing but the status asked for', () => {
    expect(bulkInput(['a'], EMPTY_BULK)).toEqual({ ids: ['a'] });
    expect(hasChoice(EMPTY_BULK)).toBe(false);
    expect(bulkInput(['a'], EMPTY_BULK, 'hidden')).toEqual({
      ids: ['a'],
      status: 'hidden',
    });
  });

  it('players and tags are added; the unknown year and no game are choices too', () => {
    const choice = {
      season: 'unknown',
      game: 'none',
      players: ['p1'],
      tags: 'old photo, #Rain, камбэк',
    };
    expect(bulkInput(['a'], choice)).toEqual({
      ids: ['a'],
      season: null,
      gameId: null,
      addPlayerIds: ['p1'],
      addTags: ['oldPhoto', 'rain'],
    });
    expect(hasChoice(choice)).toBe(true);
  });

  it('with a game the season is not sent: it is the game’s own', () => {
    expect(
      bulkInput(['a'], { ...EMPTY_BULK, season: '2020', game: 'g1' }),
    ).toEqual({ ids: ['a'], gameId: 'g1' });
  });

  it('the space in words', () => {
    expect(space(0)).toBe('0 MB');
    expect(space(340 * 1024 * 1024)).toBe('340 MB');
    expect(space(1.5 * 1024 ** 3)).toBe('1.5 GB');
  });
});
