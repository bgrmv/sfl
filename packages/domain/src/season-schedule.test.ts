import { describe, expect, it } from 'vitest';

import { seasonSchedule, type ScheduleGame } from './season-schedule.js';

// S26/27: game 1 is on 5 December 2026, game 4 on 26 December
const today = new Date('2026-12-25T10:00:00Z');
const game = (
  number: number,
  status: string,
  statistics = 0,
): ScheduleGame => ({ number, status, statistics });
const week = (games: ScheduleGame[], number: number, at = today) =>
  seasonSchedule(2027, games, at)[number - 1];

describe('seasonSchedule (S10.32)', () => {
  it('has every Saturday of the season with its day, game 1 first', () => {
    const weeks = seasonSchedule(2027, [], today);
    expect(weeks).toHaveLength(52);
    expect(weeks.map(w => w.number).slice(0, 3)).toEqual([1, 2, 3]);
    expect(weeks[0].day).toBe('2026-12-05');
    expect(weeks[3].day).toBe('2026-12-26');
  });

  it('a Saturday without a game waits when it has passed, is planned when it is ahead', () => {
    expect(week([], 3)).toMatchObject({ state: 'waiting', ahead: false });
    expect(week([], 4)).toMatchObject({ state: 'planned', ahead: true });
  });

  it('the Saturday of today is still ahead, whatever the hour', () => {
    const evening = new Date('2026-12-26T21:00:00Z');
    expect(week([], 4, evening)).toMatchObject({
      state: 'planned',
      ahead: true,
      next: true,
    });
  });

  it.each(['draft', 'review', 'published', 'skipped'] as const)(
    'a saved game says its status: %s',
    status => {
      expect(week([game(2, status, 10)], 2).state).toBe(status);
    },
  );

  it('a new game without statistics is not a draft: the week still waits or is planned', () => {
    const games = [game(2, 'new'), game(5, 'new'), game(6, 'new', 4)];
    expect(week(games, 2).state).toBe('waiting');
    expect(week(games, 5).state).toBe('planned');
    expect(week(games, 6).state).toBe('draft');
  });

  it('one week is the next game; a skipped or a published one gives the place to the week after', () => {
    const next = (games: ScheduleGame[]) =>
      seasonSchedule(2027, games, today)
        .filter(w => w.next)
        .map(w => w.number);
    expect(next([])).toEqual([4]);
    expect(next([game(4, 'draft', 10)])).toEqual([4]);
    expect(next([game(4, 'skipped')])).toEqual([5]);
    expect(next([game(4, 'published', 10), game(5, 'skipped')])).toEqual([6]);
  });

  it('a season that is over has no next game', () => {
    expect(seasonSchedule(2026, [], today).some(w => w.next || w.ahead)).toBe(
      false,
    );
  });

  it('only a week nobody fills can be skipped, only a skipped one brought back', () => {
    const games = [
      game(1, 'published', 10),
      game(2, 'draft', 10),
      game(3, 'skipped'),
      game(5, 'new'),
    ];
    const weeks = seasonSchedule(2027, games, today).slice(0, 5);
    expect(weeks.map(w => w.canSkip)).toEqual([
      false,
      false,
      false,
      true,
      true,
    ]);
    expect(weeks.map(w => w.canRestore)).toEqual([
      false,
      false,
      true,
      false,
      false,
    ]);
  });
});
