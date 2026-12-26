import { describe, expect, it } from 'vitest';

import { toIcs } from './games-ics';

const event = {
  id: 'game-2027-4',
  day: '2026-12-31',
  title: 'SFL game 4',
  text: 'Season S26/27',
  kind: 'planned' as const,
};
const now = new Date('2026-12-25T10:20:30Z');
const lines = (...events: Parameters<typeof toIcs>[0]) =>
  toIcs(events, 'SFL games', now).split('\r\n');

describe('iCalendar (RFC 5545) of the games', () => {
  it('a game is a whole day that does not make the person busy', () => {
    const out = lines(event);
    expect(out.slice(0, 3)).toEqual([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SFL//Games//EN',
    ]);
    const from = out.indexOf('BEGIN:VEVENT');
    expect(out.slice(from)).toEqual([
      'BEGIN:VEVENT',
      'UID:game-2027-4@sfl',
      'DTSTAMP:20261225T000000Z',
      'DTSTART;VALUE=DATE:20261231',
      // The end is the day after, not a part of the event
      'DTEND;VALUE=DATE:20270101',
      'SUMMARY:SFL game 4',
      'DESCRIPTION:Season S26/27',
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ]);
  });

  it('a game with an hour has its beginning, end and place', () => {
    const out = lines({
      ...event,
      place: 'Dubulti, Jūrmala',
      startsAt: '2026-12-26T07:00:00.000Z',
      endsAt: '2026-12-26T09:30:00.000Z',
    });
    expect(out).toContain('DTSTART:20261226T070000Z');
    expect(out).toContain('DTEND:20261226T093000Z');
    expect(out).toContain('LOCATION:Dubulti\\, Jūrmala');
    expect(out.join()).not.toContain('VALUE=DATE:');
  });

  it('a reason cannot add lines of its own to the calendar', () => {
    const text = 'Rain, wind; a \\ sign\r\nEND:VEVENT\nBEGIN:VALARM\u0007';
    const out = lines({ ...event, text });
    expect(out).toContain(
      'DESCRIPTION:Rain\\, wind\\; a \\\\ sign\\nEND:VEVENT\\nBEGIN:VALARM',
    );
    expect(out.filter(l => l === 'END:VEVENT')).toHaveLength(1);
  });

  it('folds a line at 75 bytes and does not cut a letter in two', () => {
    const text = 'Поле закрыто ⚽ '.repeat(12).trim();
    const out = toIcs([{ ...event, text }], 'SFL games', now);
    for (const line of out.split('\r\n'))
      expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(out).not.toContain('\uFFFD');
    expect(out.replaceAll('\r\n ', '')).toContain(`DESCRIPTION:${text}`);
  });

  it('the address of the game goes as a link', () => {
    const url = 'https://league.example/games/details/2027/1';
    expect(lines({ ...event, url })).toContain(`URL:${url}`);
  });
});
