// The games in the calendar of a phone (S10.185): open by a link, without a sign-in
import { weeksInSeason } from '@sfl/domain';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  bearer,
  createPlayers,
  gameBody,
  gameDay,
  postGame,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

const NOTE = 'Only the staff may read this';

describe('API: calendar of the games', () => {
  let t: TestApp;
  let names: string[];
  const feed = () => t.api().get('/rest/games/calendar.ics');
  const next = () => t.api().get('/rest/games/next.ics');
  const flag = async (key: string, body: Record<string, unknown>) => {
    const res = await t
      .api()
      .patch(`/rest/features/${key}`)
      .set('Authorization', bearer(t))
      .send(body);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  };
  const PAGE = ['FF_PUBLIC_PAGE_CALENDAR', 'FF_PUBLIC_CALENDAR_PAGE'];
  /** The lines of one event, long lines put together again. */
  const eventOf = (ics: string, uid: string) =>
    ics
      .replaceAll('\r\n ', '')
      .split('BEGIN:VEVENT\r\n')
      .find(e => e.startsWith(`UID:${uid}@sfl\r\n`)) ?? '';

  beforeAll(async () => {
    // Only the clock: the timers of the database driver stay real
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2024-01-03T10:00:00Z'),
    });
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    names = players.map(p => p.nickname);
    expect(names.every(Boolean)).toBe(true);
    const ids: [string, string] = [players[0].id, players[1].id];
    for (const body of [
      gameBody(ids, { number: 3 }),
      gameBody(ids, { number: 4, status: 'draft', staffNote: NOTE }),
      gameBody(ids, {
        number: 6,
        status: 'skipped',
        statistics: [],
        skipReason: 'Pitch, closed',
        staffNote: NOTE,
      }),
    ]) {
      const res = await postGame(t, body);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
    }
    for (const key of PAGE)
      await flag(key, { enabled: true, audience: 'EVERYONE' });
  });
  afterAll(async () => {
    vi.useRealTimers();
    await t.close();
  });

  it('is a calendar file, not the JSON of the API', async () => {
    const res = await feed();
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/calendar; charset=utf-8');
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    expect(res.text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(res.text.match(/BEGIN:VEVENT/g)).toHaveLength(weeksInSeason(2024));
  });

  it('a published game has the score and the link, a skipped week the reason', async () => {
    const { text } = await feed();
    const played = eventOf(text, 'game-2024-3');
    expect(played).toContain('SUMMARY:SFL game 3\\, 2:1\r\n');
    expect(played).toMatch(/URL:https?:\/\/\S+\/games\/details\/2024\/3\r\n/);
    const skipped = eventOf(text, 'game-2024-6');
    expect(skipped).toContain('SUMMARY:No SFL game this Saturday\r\n');
    expect(skipped).toContain('Pitch\\, closed');
  });

  it('speaks the language of the link; an unknown one is English as before', async () => {
    const ru = await feed().query({ lang: 'ru' });
    expect(ru.text).toContain('X-WR-CALNAME:Матчи SFL\r\n');
    expect(eventOf(ru.text, 'game-2024-3')).toContain(
      'SUMMARY:SFL\\, матч 3\\, 2:1\r\n',
    );
    const lv = await next().query({ lang: 'lv' });
    expect(lv.text).toMatch(/SUMMARY:SFL \d+\. spēle\r\n/);
    const plain = await feed();
    expect((await feed().query({ lang: 'xx' })).text).toBe(plain.text);
    expect((await feed().query('lang=ru&lang=lv')).text).toBe(plain.text);
  });

  it('a draft looks like a week without a game, and no person is named', async () => {
    const { text } = await feed();
    const strip = (uid: string) =>
      eventOf(text, uid).replace(/^UID.*|^DT.*|game \d+/gm, '');
    expect(strip('game-2024-4')).toBe(strip('game-2024-2'));
    expect(text).not.toContain(NOTE);
    for (const name of names) expect(text).not.toContain(name);
  });

  it.each(PAGE)(
    'is closed for everybody while guests do not see the page: %s',
    async key => {
      const closed = async () => {
        for (const res of [
          await feed(),
          await next(),
          await feed().set('Authorization', bearer(t)),
        ]) {
          expect(res.status).toBe(404);
          expect(res.headers['cache-control'] ?? '').not.toContain('public');
          expect(JSON.stringify(res.body)).not.toMatch(/Dubulti|09:00|VEVENT/);
        }
      };
      await flag(key, { enabled: false });
      await closed();
      // A calendar app has no sign-in: a page on trial for the admin does not open the address
      await flag(key, { enabled: true, audience: 'ADMIN' });
      await closed();
      await flag(key, { audience: 'EVERYONE' });
      expect((await feed()).status).toBe(200);
    },
  );

  it('the next game is one event, the skipped week is jumped over', async () => {
    const day = (n: number) =>
      new Date(gameDay(2024, n)).toISOString().slice(0, 10).replaceAll('-', '');
    vi.setSystemTime(new Date(gameDay(2024, 5)));
    const res = await next();
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(res.text).toContain(`DTSTART:${day(5)}T070000Z`);

    vi.setSystemTime(new Date(new Date(gameDay(2024, 5)).getTime() + 864e5));
    expect((await next()).text).toContain(`DTSTART:${day(7)}T070000Z`);
  });
});
