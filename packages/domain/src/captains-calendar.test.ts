import { describe, expect, it } from 'vitest';
import {
  CAPTAINS_CALENDARS,
  calendarQueue,
  fewestRepeats,
  resolveCalendar,
} from './captains-calendar.js';
import { orderedPool } from './captains-tournament.js';

const nick = CAPTAINS_CALENDARS[2027];

/** How many times somebody is first or second twice in a row. */
function repeatsOf(games: readonly [string, string][]) {
  const last = new Map<string, 'F' | 'S'>();
  let n = 0;
  for (const [f, s] of games) {
    if (last.get(f) === 'F') n++;
    if (last.get(s) === 'S') n++;
    last.set(f, 'F');
    last.set(s, 'S');
  }
  return n;
}

describe('the calendar of S26/27 (Nick, owner 2026-12-23)', () => {
  it('45 games of 9 captains, numbered from 1', () => {
    expect(nick).toHaveLength(45);
    expect(nick.map(g => g.number)).toEqual(nick.map((_, i) => i + 1));
    expect(new Set(nick.flatMap(g => [g.first, g.second])).size).toBe(9);
    expect(nick[0]).toEqual({ number: 1, first: 'Мамыкин', second: 'Богдан' });
  });

  it('our drafts repeat 9 times over games 3–45, the calendar drafts 31 times', () => {
    const played = nick.slice(0, 2);
    const rest = nick.slice(2);
    const ours = fewestRepeats(played, rest);
    expect(ours.repeats).toBe(9);
    const all = (drafts: readonly [string, string][]) =>
      repeatsOf([
        ...played.map(g => [g.first, g.second] as [string, string]),
        ...drafts,
      ]);
    expect(all(ours.drafts)).toBe(9);
    expect(all(rest.map(g => [g.first, g.second]))).toBe(31);
  });
});

describe('resolveCalendar', () => {
  it('matches the nicknames, case and spaces aside; reports a name that matches nobody', () => {
    const { calendar, unknown } = resolveCalendar(
      [
        { number: 1, first: 'Ник', second: 'Алик' },
        { number: 2, first: 'Ник', second: 'Нет такого' },
      ],
      [
        { id: 'n', nickname: ' ник ' },
        { id: 'a', nickname: 'Алик' },
      ],
    );
    expect(calendar).toEqual([{ number: 1, first: 'n', second: 'a' }]);
    expect(unknown).toEqual(['Нет такого']);
  });

  it('two players with one nickname: the name is not taken', () => {
    const { calendar, unknown } = resolveCalendar(
      [{ number: 1, first: 'Ник', second: 'Алик' }],
      [
        { id: 'n1', nickname: 'Ник' },
        { id: 'n2', nickname: 'Ник' },
        { id: 'a', nickname: 'Алик' },
      ],
    );
    expect(calendar).toEqual([]);
    expect(unknown).toEqual(['Ник']);
  });
});

describe('calendarQueue', () => {
  const calendar = [
    { number: 1, first: 'a', second: 'b' },
    { number: 2, first: 'c', second: 'd' },
    { number: 3, first: 'a', second: 'b' },
  ];

  it('a game played takes the earliest calendar game of its pair, whatever the drafts', () => {
    expect(
      calendarQueue([{ first: 'b', second: 'a' }], calendar).map(c => c.number),
    ).toEqual([2, 3]);
    // another pair played instead: the calendar game stays in the queue
    expect(calendarQueue([{ first: 'a', second: 'c' }], calendar)).toHaveLength(
      3,
    );
  });
});

describe('fewestRepeats', () => {
  it('who was second goes first when it costs nothing', () => {
    const r = fewestRepeats(
      [{ first: 'a', second: 'b' }],
      [{ first: 'a', second: 'c' }],
    );
    expect(r).toEqual({ drafts: [['c', 'a']], repeats: 0 });
  });

  it('looks ahead: gives up a free choice now to avoid a repeat later', () => {
    // a and b both start; then a–c and b–c follow
    const r = fewestRepeats(
      [],
      [
        { first: 'a', second: 'b' },
        { first: 'a', second: 'c' },
        { first: 'b', second: 'c' },
      ],
    );
    expect(r.repeats).toBe(repeatsOf(r.drafts));
    expect(r.repeats).toBe(0);
  });
});

describe('orderedPool', () => {
  it('who plays next in the calendar first, then the captains of the games, then the recent ones', () => {
    const games = [
      { number: 1, first: 'a', second: 'b', scoreFirst: 1, scoreSecond: 0 },
    ];
    const calendar = [
      { number: 1, first: 'a', second: 'b' },
      { number: 2, first: 'd', second: 'c' },
    ];
    expect(orderedPool(games, ['e', 'a'], calendar)).toEqual([
      'd',
      'c',
      'a',
      'b',
      'e',
    ]);
  });
});
