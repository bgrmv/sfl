import { saturdaysOfSeason } from '@sfl/domain';
import { describe, expect, it } from 'vitest';
import type { IGameDTO } from '@entities/game';
import {
  markOf,
  seasonItems,
  gamesOf,
  shows,
  showOf,
  todayItem,
  workSections,
  viewOf,
  type GameItem,
} from './games-view';

const ready = [
  { playerId: 'a', teamId: 't1', isCaptain: true, position: 'GK' },
  { playerId: 'b', teamId: 't2', isCaptain: true, position: 'DEF' },
];
const game = (over: Record<string, unknown> = {}) =>
  ({
    id: 'g',
    number: 3,
    season: 2026,
    status: 'draft',
    playedAt: '2026-01-17T00:00:00.000Z',
    teams: [{ id: 't1' }, { id: 't2' }],
    halfTimeAfter: 0,
    statistics: ready,
    confirmations: [],
    ...over,
  }) as unknown as IGameDTO;

describe('markOf: the state of a game, as the ribbon shows it (S10.120)', () => {
  it('published is played, skipped is skipped', () => {
    expect(markOf(game({ status: 'published' }), 'me')).toBe('played');
    expect(markOf(game({ status: 'skipped' }), 'me')).toBe('skipped');
  });

  it('a new game or a draft that fails the checklist is still to finish', () => {
    expect(markOf(game({ status: 'new' }), 'me')).toBe('new');
    expect(markOf(game({ statistics: [] }), 'me')).toBe('new');
  });

  it('my ready draft is my turn, a review waits for others once I confirmed it (S10.142)', () => {
    expect(markOf(game({ createdBy: 'me' }), 'me')).toBe('confirm');
    expect(markOf(game({ createdBy: 'ann' }), 'me')).toBe('draft');
    expect(
      markOf(
        game({
          status: 'review',
          createdBy: 'me',
          confirmations: [{ accountId: 'me', at: 'x' }],
        }),
        'me',
      ),
    ).toBe('draft');
    expect(markOf(game({ status: 'review', createdBy: 'ann' }), 'me')).toBe(
      'confirm',
    );
  });
});

describe('the address of the page: the view and the filter', () => {
  it('an unknown view is the table, an unknown filter is All', () => {
    expect(viewOf('cards')).toBe('cards');
    expect(viewOf('calendar')).toBe('calendar');
    expect(viewOf(undefined)).toBe('table');
    expect(viewOf('nonsense')).toBe('table');
    expect(showOf('confirm')).toBe('confirm');
    expect(showOf('missing')).toBe('missing');
    expect(showOf(undefined)).toBe('all');
    expect(showOf('nonsense')).toBe('all');
  });
});

describe('seasonItems: the saved games and the missing Saturdays in one list', () => {
  it('keeps the saved games, adds a missing Saturday with its date, by number', () => {
    const items = seasonItems(
      [
        game({ id: 'a', number: 5 }),
        game({ id: 'p', number: 4, status: 'placeholder' }),
        game({ id: 'b', number: 2 }),
      ],
      [3],
      2026,
    );
    expect(items.map(i => [i.number, i.game?.id ?? null])).toEqual([
      [2, 'b'],
      [3, null],
      [5, 'a'],
    ]);
    expect(items[1].iso).toBe(
      saturdaysOfSeason(2026)[2].toISOString().slice(0, 10),
    );
    expect(items[1].mark).toBe('missed');
  });
});

describe('shows: the filters of every view', () => {
  const items = seasonItems(
    [
      game({ id: 'mine', number: 1, createdBy: 'me' }),
      game({ id: 'todo', number: 2, createdBy: 'ann', status: 'review' }),
      game({ id: 'pub', number: 3, status: 'published' }),
      game({
        id: 'done',
        number: 4,
        createdBy: 'ann',
        status: 'review',
        confirmations: [{ accountId: 'me', at: 'x' }],
      }),
    ],
    [5],
    2026,
  );
  const ids = (show: Parameters<typeof shows>[1]) =>
    items
      .filter(i => shows(i, show, 'me'))
      .map((i: GameItem) => i.game?.id ?? `missing ${i.number}`);

  it('All has everything, the missing Saturdays too', () => {
    expect(ids('all')).toEqual(['mine', 'todo', 'pub', 'done', 'missing 5']);
  });

  it('On review, My pending and To confirm are the games not published yet', () => {
    expect(ids('review')).toEqual(['mine', 'todo', 'done']);
    expect(ids('mine')).toEqual(['mine']);
    expect(ids('confirm')).toEqual(['todo']);
  });

  it('Published and Missing', () => {
    expect(ids('published')).toEqual(['pub']);
    expect(ids('missing')).toEqual(['missing 5']);
  });
});

describe('todayItem: the Saturday of today without a game (S10.197)', () => {
  // 26 December 2026 is a Saturday, game 4 of S26/27
  const saturday = new Date(2026, 11, 26, 8);
  it('is there on a Saturday of the season until its game is saved', () => {
    expect(todayItem([], 2027, saturday)).toMatchObject({
      number: 4,
      iso: '2026-12-26',
      today: true,
    });
    expect(
      todayItem([game({ season: 2027, number: 4 })], 2027, saturday),
    ).toBeNull();
    // A skipped week is saved too: nobody is asked for its game
    expect(
      todayItem(
        [game({ season: 2027, number: 4, status: 'skipped' })],
        2027,
        saturday,
      ),
    ).toBeNull();
  });

  it('is not there on another day or in another season', () => {
    expect(todayItem([], 2027, new Date(2026, 11, 25, 23, 30))).toBeNull();
    expect(todayItem([], 2026, saturday)).toBeNull();
  });

  it('goes by the calendar of the person, not by UTC', () => {
    expect(todayItem([], 2027, new Date(2026, 11, 26, 0, 15))?.iso).toBe(
      '2026-12-26',
    );
    expect(todayItem([], 2027, new Date(2026, 11, 26, 23, 45))?.iso).toBe(
      '2026-12-26',
    );
  });
});

describe('workSections: what needs work comes first (S10.197)', () => {
  const items = seasonItems(
    [
      game({ id: 'pub', number: 1, status: 'published' }),
      game({ id: 'draft', number: 2 }),
      game({ id: 'skip', number: 3, status: 'skipped' }),
      game({ id: 'new', number: 4, status: 'new', statistics: [] }),
    ],
    [5],
    2026,
  );
  it('every game is in exactly one part; an empty part is left out, but not the first', () => {
    expect(
      workSections(items).map(s => [s.key, s.items.map(i => i.number)]),
    ).toEqual([
      ['work', [2, 4, 5]],
      ['published', [1]],
      ['skipped', [3]],
    ]);
    expect(workSections([]).map(s => s.key)).toEqual(['work']);
  });

  it('gamesOf keeps the games of a captain and of a player', () => {
    const numbers = (captain: string, player: string) =>
      gamesOf(items, { captain, player }).map(i => i.number);
    expect(numbers('', '')).toEqual([1, 2, 3, 4, 5]);
    expect(numbers('a', '')).toEqual([1, 2, 3]);
    expect(numbers('nobody', '')).toEqual([]);
    expect(numbers('a', 'b')).toEqual([1, 2, 3]);
  });
});
