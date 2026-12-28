import {
  compareCounts,
  isStale,
  nextDumpAt,
  toRemove,
  type StoredDump,
} from './rules';

const HOUR = 60 * 60_000;

describe('the schedule: 05:00 in Riga (S6.12)', () => {
  it.each([
    // Winter is UTC+2
    ['2026-12-28T02:59:00Z', '2026-12-28T03:00:00Z'],
    ['2026-12-28T03:00:00Z', '2026-12-29T03:00:00Z'],
    ['2026-12-28T22:30:00Z', '2026-12-29T03:00:00Z'],
    // Summer is UTC+3
    ['2026-07-01T00:00:00Z', '2026-07-01T02:00:00Z'],
    ['2026-07-01T02:00:00Z', '2026-07-02T02:00:00Z'],
    // The clocks go forward on the 29th of March: the day after is 23 hours long
    ['2026-03-28T04:00:00Z', '2026-03-29T02:00:00Z'],
    // and back on the 25th of October
    ['2026-10-24T03:00:00Z', '2026-10-25T03:00:00Z'],
  ])('after %s the next dump is at %s', (now, next) => {
    expect(nextDumpAt(new Date(now))).toEqual(new Date(next));
  });
});

/** `day`: the older the smaller. */
const dump = (
  day: number,
  reason: StoredDump['reason'] = 'schedule',
  verified = true,
): StoredDump => ({
  name: `${reason}-${String(day).padStart(2, '0')}${verified ? '' : '-bad'}`,
  at: new Date(Date.UTC(2026, 0, day)),
  reason,
  verified,
});

describe('rotation (S6.12)', () => {
  const keep = { schedule: 3, other: 2 };

  it('counts the dumps of the schedule apart from the rest', () => {
    const dumps = [
      ...[1, 2, 3, 4].map(day => dump(day)),
      dump(5, 'manual'),
      dump(6, 'predeploy'),
      dump(7, 'premigration'),
    ];
    expect(toRemove(dumps, keep).sort()).toEqual(['manual-05', 'schedule-01']);
  });

  it('many deploys do not push the daily history out', () => {
    const dumps = [
      ...[1, 2, 3].map(day => dump(day)),
      ...[4, 5, 6, 7, 8, 9].map(day => dump(day, 'predeploy')),
    ];
    expect(toRemove(dumps, keep).sort()).toEqual(
      [4, 5, 6, 7].map(day => `predeploy-0${day}`),
    );
  });

  it('a dump that failed the check does not push a checked one out', () => {
    const dumps = [
      ...[1, 2, 3].map(day => dump(day)),
      dump(4, 'schedule', false),
      dump(5, 'schedule', false),
    ];
    // The newest failure stays to be seen, the older one goes
    expect(toRemove(dumps, keep)).toEqual(['schedule-04-bad']);
  });

  it('failures fill only the room the checked dumps leave', () => {
    const dumps = [
      dump(1),
      dump(2, 'schedule', false),
      dump(3, 'schedule', false),
      dump(4, 'schedule', false),
    ];
    expect(toRemove(dumps, keep)).toEqual(['schedule-02-bad']);
  });

  it('the last checked dump is never removed', () => {
    const dumps = [
      dump(1),
      ...[2, 3, 4, 5, 6].map(day => dump(day, 'schedule', false)),
    ];
    expect(toRemove(dumps, { schedule: 1, other: 1 })).not.toContain(
      'schedule-01',
    );
  });
});

describe('counts of the restored copy (S6.12)', () => {
  const before = { games: 10, players: 5, sessions: 3 };

  it('the same numbers pass', () => {
    expect(compareCounts(before, before, before)).toEqual([]);
  });

  it('a number between the ones before and after the dump passes', () => {
    expect(
      compareCounts(
        { games: 10, players: 5 },
        { games: 12, players: 4 },
        { games: 11, players: 4 },
      ),
    ).toEqual([]);
  });

  it('tells what is lost, extra or missing', () => {
    expect(
      compareCounts(
        { games: 10, players: 5, tags: 0 },
        { games: 10, players: 5, tags: 0 },
        { games: 9, players: 6 },
      ),
    ).toEqual([
      'games: 9 restored, 10 in the database',
      'players: 6 restored, 5 in the database',
      'tags: not restored',
    ]);
  });

  it.each([
    'sessions',
    'serverload',
    'notifications',
    'oauth_states',
    'registrations',
    'alerts',
  ])('%s changes on its own: only its presence is checked', name => {
    expect(
      compareCounts({ [name]: 100 }, { [name]: 200 }, { [name]: 1 }),
    ).toEqual([]);
    expect(compareCounts({ [name]: 1 }, { [name]: 1 }, {})).toEqual([
      `${name}: not restored`,
    ]);
  });
});

describe('a checked dump older than 26 hours is stale (S6.12)', () => {
  const now = new Date('2026-12-28T12:00:00Z');
  const ago = (hours: number) => new Date(now.getTime() - hours * HOUR);

  it('tells', () => {
    expect(isStale(null, now)).toBe(true);
    expect(isStale(ago(27), now)).toBe(true);
    expect(isStale(ago(25), now)).toBe(false);
  });
});
