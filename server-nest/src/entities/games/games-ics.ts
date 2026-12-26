import type { CalendarEvent } from '@sfl/domain';

const DAY_MS = 86_400_000;
const LINE_BYTES = 75;

/** TEXT of RFC 5545, 3.3.11: a new line, a comma or a semicolon must not end the value. */
const escapeText = (text: string) =>
  text
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex -- control characters are not allowed in a calendar
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
    .replace(/[\\;,]/g, '\\$&')
    .replace(/\n/g, '\\n');

/** A line longer than 75 bytes goes on in the next one after a space (3.1); a letter stays whole. */
function fold(line: string): string {
  let out = '';
  let bytes = 0;
  for (const char of line) {
    const size = Buffer.byteLength(char);
    if (bytes + size > LINE_BYTES) {
      out += '\r\n ';
      bytes = 1;
    }
    out += char;
    bytes += size;
  }
  return out;
}

const dayOf = (date: Date) =>
  date.toISOString().slice(0, 10).replaceAll('-', '');

const momentOf = (iso: string) => iso.slice(0, 19).replace(/[-:]/g, '') + 'Z';

/** From the gathering to the end; a game without an hour is the whole day. */
function timeLines({ day, startsAt, endsAt }: CalendarEvent): string[] {
  if (startsAt && endsAt)
    return [`DTSTART:${momentOf(startsAt)}`, `DTEND:${momentOf(endsAt)}`];
  const start = new Date(`${day}T00:00:00Z`);
  return [
    `DTSTART;VALUE=DATE:${dayOf(start)}`,
    `DTEND;VALUE=DATE:${dayOf(new Date(start.getTime() + DAY_MS))}`,
  ];
}

function eventLines(event: CalendarEvent, stamp: string): string[] {
  return [
    'BEGIN:VEVENT',
    `UID:${event.id}@sfl`,
    `DTSTAMP:${stamp}`,
    ...timeLines(event),
    `SUMMARY:${escapeText(event.title)}`,
    `DESCRIPTION:${escapeText(event.text)}`,
    ...(event.place ? [`LOCATION:${escapeText(event.place)}`] : []),
    ...(event.url ? [`URL:${event.url}`] : []),
    // Not everybody who subscribes plays: the day must not look busy
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
  ];
}

/** The events as an iCalendar file (RFC 5545), with the name and the pace of a subscription (RFC 7986). */
export function toIcs(
  events: readonly CalendarEvent[],
  name: string,
  now = new Date(),
): string {
  // The day, not the moment: the file changes only when the games do
  const stamp = `${dayOf(now)}T000000Z`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SFL//Games//EN',
    'CALSCALE:GREGORIAN',
    `NAME:${escapeText(name)}`,
    `X-WR-CALNAME:${escapeText(name)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT12H',
    'X-PUBLISHED-TTL:PT12H',
    ...events.flatMap(event => eventLines(event, stamp)),
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}
