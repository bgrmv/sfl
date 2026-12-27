import { calendarView, type CalendarInput } from './calendar-view';

const game = (number: number, first: string, second: string, a = 1, b = 0) => ({
  status: 'published',
  number,
  metadata: {
    captainFirstDraft: first,
    captainSecondDraft: second,
    scoreFirstDraft: a,
    scoreSecondDraft: b,
  },
});
const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
const view = (input: Partial<CalendarInput>) =>
  calendarView({
    season: 2027,
    games: [],
    recentCaptains: ids,
    players: ids.map(id => ({ id, displayName: id.toUpperCase() })),
    current: true,
    skipped: [],
    ...input,
  });

describe('calendarView (S10.137)', () => {
  it('the season that goes on: the results, then the rest of the 45 games', () => {
    const v = view({
      games: [game(1, 'a', 'b', 3, 1), game(3, 'c', 'd', 2, 2)],
    });
    expect(v.played).toEqual([
      {
        label: '1',
        firstId: 'a',
        secondId: 'b',
        first: 'A',
        second: 'B',
        score: '3:1',
        winner: 'first',
        game: 1,
      },
      {
        label: '2',
        firstId: 'c',
        secondId: 'd',
        first: 'C',
        second: 'D',
        score: '2:2',
        winner: null,
        game: 3,
      },
    ]);
    expect(v.ahead).toHaveLength(43);
    expect(v.ahead[0].order).toBe(3);
    expect(v.playoffLeft).toBe(7);
    // 52 Saturdays: 2 played, 50 left for 43 + 7 games
    expect(v.saturdays).toEqual({ left: 50, needed: 50, short: 0 });
    expect(v.ahead.some(g => g.late)).toBe(false);
  });

  it('skipped weeks: the last games of the stage do not fit, the days are named', () => {
    const v = view({ skipped: [{ number: 4 }, { number: 2 }] });
    expect(v.saturdays).toEqual({ left: 50, needed: 52, short: 2 });
    expect(v.ahead.filter(g => g.late).map(g => g.order)).toEqual([44, 45]);
    expect(v.skipped).toEqual(['12 December 2026', '26 December 2026']);
  });

  it('the pairs of the calendar of the organizer are marked', () => {
    const v = view({
      calendar: [{ number: 1, first: 'e', second: 'f' }],
    });
    expect([v.ahead[0].planned, v.ahead[1].planned]).toEqual([true, false]);
    expect([v.ahead[0].first, v.ahead[0].second].sort()).toEqual(['E', 'F']);
  });

  it('a past season: only the results, nothing ahead', () => {
    const v = view({
      current: false,
      games: [game(1, 'a', 'b')],
      skipped: [{ number: 2 }],
    });
    expect(v.played).toHaveLength(1);
    expect([v.ahead, v.saturdays, v.playoffLeft]).toEqual([[], null, 0]);
  });

  it('the play-off after the regular stage: its games by the round', () => {
    // three entrants: 45 games, then the final of the two best
    const pairs = [
      ['a', 'b'],
      ['a', 'c'],
      ['b', 'c'],
    ];
    const games = Array.from({ length: 45 }, (_, i) =>
      game(i + 1, pairs[i % 3][0], pairs[i % 3][1]),
    );
    const entrants = ['a', 'b', 'c'];
    const open = view({ games, entrants });
    expect([open.ahead.length, open.playoffLeft]).toEqual([0, 1]);
    const done = view({
      games: [...games, game(46, 'b', 'a', 0, 2)],
      entrants,
    });
    expect(done.played.at(-1)).toMatchObject({
      label: 'Final',
      first: 'B',
      winner: 'second',
      game: 46,
    });
    expect(done.playoffLeft).toBe(0);
  });
});
