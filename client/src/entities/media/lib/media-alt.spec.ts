import { describe, expect, it } from 'vitest';
import type { MediaDTO } from '@sfl/schemas';
import { EN } from '../i18n/en';
import { LV } from '../i18n/lv';
import { RU } from '../i18n/ru';
import { albumOrder, byPlace } from './album-order';
import { mediaAlt, NO_GAMES, NO_NAMES } from './media-alt';

const item = (over: Partial<MediaDTO> = {}) =>
  ({
    id: 'a',
    kind: 'photo',
    caption: '',
    takenAt: null,
    gameId: null,
    playerIds: [],
    tagIds: [],
    ...over,
  }) as unknown as MediaDTO;
const known = {
  people: new Map([['p', { label: 'Ivan', link: [] }]]),
  tags: new Map([['t', { label: 'goal', link: [] }]]),
  games: new Map([['g', 9]]),
};
const nothing = { people: NO_NAMES, tags: NO_NAMES, games: NO_GAMES };

describe('mediaAlt (S15.24)', () => {
  const full = item({
    gameId: 'g',
    // Half to midnight in Riga: still that day
    takenAt: '2026-12-27T23:30:00.000Z',
    tagIds: ['t', 'unknown'],
    playerIds: ['p', 'hidden'],
  });

  it('tells the number, the game, the day, the tags and who is on it; an unknown id is left out', () => {
    const list = [item(), full, item()];
    expect(mediaAlt(EN, list, 1, known)).toBe(
      'Photo 2 of 3, game 9, 27 December 2026, goal, Ivan',
    );
    expect(mediaAlt(LV, list, 1, known)).toContain('Foto 2 no 3, 9. spēle, ');
    expect(mediaAlt(RU, list, 1, known)).toContain('Фото 2 из 3, матч 9, ');
  });

  it('the own caption goes first; no two of a list are the same', () => {
    const list = [item({ caption: 'Team' }), item(), item({ kind: 'video' })];
    expect(list.map((_, i) => mediaAlt(EN, list, i, nothing))).toEqual([
      'Team, Photo 1 of 3',
      'Photo 2 of 3',
      'Video 3 of 3',
    ]);
    expect(mediaAlt(EN, [item()], 0, nothing)).toBe('Photo');
  });
});

describe('the order of an album (S15.24)', () => {
  const ids = (list: readonly MediaDTO[]) => list.map(m => m.id);
  it('a chosen order is kept as it is after the preview; without one the videos come second', () => {
    const list = [
      item({ id: 'a' }),
      item({ id: 'b' }),
      item({ id: 'v', kind: 'video' }),
      item({ id: 'c', cover: true }),
    ];
    expect(ids(albumOrder(list))).toEqual(['c', 'v', 'a', 'b']);
    const numbered = list.map((m, i) => ({ ...m, place: i + 1 }));
    expect(ids(albumOrder(numbered))).toEqual(['c', 'a', 'b', 'v']);
  });

  it('those without a number go last, by time', () => {
    expect(
      ids(
        byPlace([
          item({ id: 'late', takenAt: '2026-12-27T20:00:00.000Z' }),
          item({ id: 'early', takenAt: '2026-12-27T19:00:00.000Z' }),
          item({ id: 'two', place: 2 }),
          item({ id: 'one', place: 1 }),
        ]),
      ),
    ).toEqual(['one', 'two', 'early', 'late']);
  });
});
