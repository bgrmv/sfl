/** The league lives in Riga: its midnight starts a new day of the counts (S9.4). */
const ZONE = 'Europe/Riga';
const DAY = 24 * 3600 * 1000;
/** A person who does nothing for longer than this has stopped reading. */
const IDLE = 60_000;

const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The day of the league at this moment, as its midnight in UTC. */
export function leagueDay(at: Date): Date {
  const parts = Object.fromEntries(
    calendar.formatToParts(at).map(({ type, value }) => [type, Number(value)]),
  );
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

export const daysBefore = (day: Date, days: number): Date =>
  new Date(day.getTime() - days * DAY);

/**
 * How long a person really looks at a page (GLOSSARY: Время в разделе): the time between two
 * actions, but not more than a minute of it, and nothing while the tab is hidden. Moments are
 * in milliseconds of any clock that does not go back.
 */
export class Attention {
  private last: number | null = null;
  private counted = 0;

  /** The person did something, or came back to the page. */
  touch(now: number): void {
    if (this.last !== null) this.counted += Math.min(now - this.last, IDLE);
    this.last = now;
  }

  /** The page is not seen any more. */
  pause(now: number): void {
    if (this.last !== null) this.touch(now);
    this.last = null;
  }

  /** The whole seconds since the last `take`. */
  take(now: number): number {
    if (this.last !== null) this.touch(now);
    const seconds = Math.floor(this.counted / 1000);
    this.counted -= seconds * 1000;
    return seconds;
  }
}
