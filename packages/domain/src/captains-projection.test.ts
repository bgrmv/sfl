import { describe, expect, it } from 'vitest';
import {
  CAPTAINS_CALENDARS,
  resolveCalendar,
  type CalendarEntry,
} from './captains-calendar.js';
import { projectRegularStage, saturdaysCheck } from './captains-projection.js';
import {
  suggestCaptainPairs,
  type TournamentGame,
} from './captains-tournament.js';

const game = (
  number: number,
  first: string,
  second: string,
): TournamentGame => ({ number, first, second, scoreFirst: 1, scoreSecond: 0 });

const nine = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
const pairOf = (g: { first: string; second: string }) =>
  [g.first, g.second].sort().join('|');

function repeatsOf(games: readonly { first: string; second: string }[]) {
  const last = new Map<string, 1 | 2>();
  let n = 0;
  for (const g of games) {
    if (last.get(g.first) === 1) n++;
    if (last.get(g.second) === 2) n++;
    last.set(g.first, 1);
    last.set(g.second, 2);
  }
  return n;
}

describe('projectRegularStage (S10.137)', () => {
  it('a season of 9 captains: 45 games, every pair met, 10 games each, the drafts in turn', () => {
    const ahead = projectRegularStage([], nine);
    expect(ahead.map(g => g.order)).toEqual(
      Array.from({ length: 45 }, (_, i) => i + 1),
    );
    expect(new Set(ahead.map(pairOf)).size).toBe(36);
    for (const id of nine) {
      const own = ahead.filter(g => g.first === id || g.second === id);
      expect(own).toHaveLength(10);
      expect(own.filter(g => g.first === id)).toHaveLength(5);
    }
    expect(repeatsOf(ahead)).toBe(0);
  });

  it('goes on from the games played, whatever their weeks', () => {
    // week 2 was skipped: the queue moved, the order did not
    const played = [game(1, 'a', 'b'), game(3, 'c', 'd')];
    const ahead = projectRegularStage(played, nine);
    expect(ahead).toHaveLength(43);
    expect(ahead[0].order).toBe(3);
    expect(new Set([...played, ...ahead].map(pairOf)).size).toBe(36);
    expect(repeatsOf([...played, ...ahead])).toBe(0);
  });

  it('the first game is the first suggestion of the next Saturday', () => {
    const played = [game(1, 'a', 'b'), game(2, 'c', 'a')];
    const { calendar } = nick();
    for (const [pool, options] of [
      [nine, {}],
      [[], { calendar }],
    ] as const) {
      const [s] = suggestCaptainPairs(played, pool, [], options);
      const [next] = projectRegularStage(played, pool, options);
      expect([next.first, next.second]).toEqual([s.first, s.second]);
    }
  });

  it('with the calendar of the organizer: its pairs in its order, its numbers kept', () => {
    const { calendar } = nick();
    const ahead = projectRegularStage([], [], { calendar });
    expect(ahead.map(g => g.calendar)).toEqual(calendar.map(c => c.number));
    expect(ahead.map(pairOf)).toEqual(calendar.map(pairOf));
  });

  it('is what the first suggestion of every week gives', () => {
    const { calendar } = nick();
    const games: TournamentGame[] = [];
    for (let n = 1; n <= 12; n++) {
      const [s] = suggestCaptainPairs(games, [], [], { calendar });
      games.push(game(n, s.first, s.second));
    }
    expect(
      projectRegularStage([], [], { calendar })
        .slice(0, 12)
        .map(g => [g.first, g.second]),
    ).toEqual(games.map(g => [g.first, g.second]));
  });

  it('a short calendar: then the pairs that met the least', () => {
    const calendar: CalendarEntry[] = [{ number: 7, first: 'a', second: 'b' }];
    const ahead = projectRegularStage([], ['a', 'b', 'c'], {
      calendar,
      regularGames: 3,
    });
    expect(ahead.map(g => g.calendar)).toEqual([7, null, null]);
    expect(new Set(ahead.map(pairOf)).size).toBe(3);
  });

  it('no games ahead when the stage is over or there are no two captains', () => {
    expect(
      projectRegularStage([game(1, 'a', 'b')], ['a', 'b'], { regularGames: 1 }),
    ).toEqual([]);
    expect(projectRegularStage([], ['a'])).toEqual([]);
  });
});

describe('saturdaysCheck (S10.137)', () => {
  // S26/27 has 52 Saturdays: 45 games and 7 of the play-off take them all
  it('no skipped week: everything fits', () => {
    expect(
      saturdaysCheck(2027, {
        published: [1, 2],
        skipped: [],
        regularLeft: 43,
        playoffLeft: 7,
      }),
    ).toEqual({ left: 50, needed: 50, short: 0 });
  });

  it('every skipped week takes a Saturday, past or ahead', () => {
    expect(
      saturdaysCheck(2027, {
        published: [1, 3],
        skipped: [2, 20],
        regularLeft: 43,
        playoffLeft: 7,
      }),
    ).toEqual({ left: 48, needed: 50, short: 2 });
  });

  it('a week counts once, a number out of the season does not count', () => {
    expect(
      saturdaysCheck(2027, {
        published: [1, 1],
        skipped: [1, 0, 60],
        regularLeft: 1,
        playoffLeft: 0,
      }),
    ).toEqual({ left: 51, needed: 1, short: 0 });
  });
});

/** The calendar of S26/27 with the names as ids. */
function nick() {
  const names = CAPTAINS_CALENDARS[2027];
  return resolveCalendar(
    names,
    [...new Set(names.flatMap(g => [g.first, g.second]))].map(n => ({
      id: n,
      nickname: n,
    })),
  );
}
