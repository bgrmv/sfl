import type { BackupReason } from '@sfl/schemas';

/** The rules of the dumps (S6.12): when, what stays, what passes the check. */

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

const ZONE = 'Europe/Riga';
const DUMP_HOUR = 5;

/** A checked dump older than this is a trouble: a day and the time to make the next one. */
const STALE_AFTER = 26 * HOUR;

export const isStale = (verifiedAt: Date | null, now: Date): boolean =>
  !verifiedAt || now.getTime() - verifiedAt.getTime() > STALE_AFTER;

/** How much the clock of the zone is ahead of UTC at this moment. */
function zoneOffset(at: number): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: ZONE,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
      .formatToParts(at)
      .map(({ type, value }) => [type, Number(value)]),
  );
  const { year, month, day, hour, minute, second } = parts;
  return (
    Date.UTC(year, month - 1, day, hour, minute, second) -
    Math.floor(at / 1000) * 1000
  );
}

/** The next 05:00 in Riga. The clocks change at 03:00 and 04:00, so 05:00 happens once a day. */
export function nextDumpAt(now: Date): Date {
  const local = now.getTime() + zoneOffset(now.getTime());
  const day = Math.floor(local / DAY) * DAY;
  for (const days of [0, 1]) {
    const wall = day + days * DAY + DUMP_HOUR * HOUR;
    const at = wall - zoneOffset(wall);
    if (at > now.getTime()) return new Date(at);
  }
  return new Date(day + 2 * DAY + DUMP_HOUR * HOUR - zoneOffset(day));
}

export interface StoredDump {
  name: string;
  at: Date;
  reason: BackupReason;
  verified: boolean;
}

export interface Keep {
  schedule: number;
  other: number;
}

/**
 * The names to remove. The dumps of the schedule and the rest are counted apart, so that many
 * deploys do not push the daily history out. A dump that failed the check never pushes a checked
 * one out: it takes only the room left, and the newest one always stays to be seen.
 */
export function toRemove(dumps: readonly StoredDump[], keep: Keep): string[] {
  const newestFirst = [...dumps].sort(
    (a, b) => b.at.getTime() - a.at.getTime(),
  );
  const pools = [
    {
      limit: keep.schedule,
      dumps: newestFirst.filter(d => d.reason === 'schedule'),
    },
    {
      limit: keep.other,
      dumps: newestFirst.filter(d => d.reason !== 'schedule'),
    },
  ];
  return pools.flatMap(({ limit, dumps }) => {
    const checked = dumps.filter(d => d.verified);
    const failed = dumps.filter(d => !d.verified);
    const room = Math.max(1, limit - checked.length);
    return [...checked.slice(limit), ...failed.slice(room)].map(d => d.name);
  });
}

/** Documents by collection. */
export type Counts = Record<string, number>;

/** Written by the server on its own all the time, some of them with a lifetime. */
const VOLATILE = new Set([
  'sessions',
  'serverload',
  'notifications',
  'oauth_states',
  'registrations',
  'alerts',
]);

/**
 * What is wrong with a restored copy: a number must lie between the ones of the database
 * before and after the dump. No problems: an empty list.
 */
export function compareCounts(
  before: Counts,
  after: Counts,
  restored: Counts,
): string[] {
  const names = Object.keys(before).filter(name => name in after);
  return names.sort().flatMap(name => {
    const found = restored[name];
    if (found === undefined) return [`${name}: not restored`];
    const [low, high] = [before[name], after[name]].sort((a, b) => a - b);
    if (VOLATILE.has(name) || (found >= low && found <= high)) return [];
    return [`${name}: ${found} restored, ${after[name]} in the database`];
  });
}
