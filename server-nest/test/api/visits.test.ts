// Visit statistics without people (S9.4, ADR 0046).
import type { VisitsReport } from '@sfl/schemas';
import { daysBefore, leagueDay } from '@sfl/domain';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { FeaturesService } from '../../src/entities/features/features.service';
import { bearer } from '../helpers/fixtures';
import {
  ADMIN_EMAIL,
  createTestApp,
  TestApp,
  USER_EMAIL,
} from '../helpers/test-app';

describe('API: visit statistics', () => {
  let t: TestApp;
  const today = leagueDay(new Date());

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());
  beforeEach(async () => {
    await t.model('Visit').deleteMany({});
    await t.model('User').updateMany({}, { $unset: { lastVisitOn: 1 } });
  });

  const send = (body: object, headers: Record<string, string> = {}) =>
    t.api().post('/rest/visits').set(headers).send(body);
  const report = async (query = '') =>
    (
      await t
        .api()
        .get(`/rest/visits${query}`)
        .set({ Authorization: bearer(t) })
    ).body.data as VisitsReport;
  const lastVisitOf = async (email: string) =>
    (await t.model('User').findOne({ email }).lean()).lastVisitOn;

  it('a guest is counted: the openings and the time of a section add up', async () => {
    expect(
      (await send({ section: 'captains', opened: true, seconds: 40 })).status,
    ).toBe(202);
    await send({ section: 'captains', opened: false, seconds: 20 });
    await send({ section: 'captains', opened: true, seconds: 5 });
    await send({ section: 'home', opened: true, seconds: 1 });

    const { sections, days } = await report();
    expect(sections).toEqual([
      { section: 'captains', opens: 2, seconds: 65 },
      { section: 'home', opens: 1, seconds: 1 },
    ]);
    expect(days).toHaveLength(7);
    expect(days.at(-1)).toEqual({
      day: today.toISOString().slice(0, 10),
      opens: 3,
    });
  });

  it('stores the day, the section and two sums: nothing about the visitor', async () => {
    await send(
      { section: 'player', opened: true, seconds: 3 },
      { Authorization: bearer(t), 'User-Agent': 'Firefox' },
    );

    const stored = await t.model('Visit').find().lean();
    expect(stored).toEqual([
      {
        _id: expect.anything(),
        day: today,
        section: 'player',
        opens: 1,
        seconds: 3,
      },
    ]);
    // The log of actions names the person: a visit is not an action
    expect(await t.model('Audit').countDocuments({ route: /visits/ })).toBe(0);
  });

  it('refuses which player it was, an unknown section and a forged time', async () => {
    const good = { section: 'player', opened: true, seconds: 3 };
    for (const bad of [
      { ...good, playerId: '64b7f0f0f0f0f0f0f0f0f0f0' },
      { ...good, section: 'admin' },
      { ...good, seconds: 1801 },
      { ...good, seconds: -1 },
      { section: 'player' },
    ]) {
      expect((await send(bad)).status).toBe(400);
    }
    expect(await t.model('Visit').countDocuments()).toBe(0);
  });

  it('a robot is not a visitor', async () => {
    const res = await send(
      { section: 'home', opened: true, seconds: 3 },
      { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' },
    );
    expect(res.status).toBe(202);
    expect(await t.model('Visit').countDocuments()).toBe(0);
  });

  it('visits at the same moment are all counted', async () => {
    await Promise.all(
      Array.from({ length: 10 }, () =>
        send({ section: 'stats', opened: true, seconds: 2 }),
      ),
    );
    expect((await report()).sections).toEqual([
      { section: 'stats', opens: 10, seconds: 20 },
    ]);
  });

  it('the range cuts the older days', async () => {
    await t.model('Visit').create([
      { day: daysBefore(today, 6), section: 'games', opens: 1, seconds: 10 },
      { day: daysBefore(today, 7), section: 'games', opens: 2, seconds: 20 },
      { day: daysBefore(today, 30), section: 'games', opens: 4, seconds: 40 },
    ]);
    const opens = async (query: string) =>
      (await report(query)).sections[0].opens;

    expect(await opens('')).toBe(1);
    expect(await opens('?range=month')).toBe(3);
    expect(await opens('?range=quarter')).toBe(7);
    expect((await report('?range=year')).days).toHaveLength(365);
    const res = await t
      .api()
      .get('/rest/visits?range=ever')
      .set({ Authorization: bearer(t) });
    expect(res.status).toBe(400);
  });

  describe('active people', () => {
    it('a sign-in and a return to the site leave only the day', async () => {
      const { cookie } = await t.signIn(USER_EMAIL);
      expect(await lastVisitOf(USER_EMAIL)).toEqual(today);

      await t
        .model('User')
        .updateOne(
          { email: USER_EMAIL },
          { lastVisitOn: daysBefore(today, 9) },
        );
      const res = await t
        .api()
        .post('/rest/auth/refresh')
        .set('Cookie', cookie);
      expect(res.status).toBe(201);
      expect(await lastVisitOf(USER_EMAIL)).toEqual(today);
      // Nobody is shown it, the person of the session included
      expect(JSON.stringify(res.body)).not.toContain('lastVisitOn');
    });

    it('are counted for 7 and 30 days, today included', async () => {
      const visited = (email: string, ago: number) =>
        t
          .model('User')
          .updateOne({ email }, { lastVisitOn: daysBefore(today, ago) });
      await visited(ADMIN_EMAIL, 6);
      await visited(USER_EMAIL, 7);
      expect((await report()).people).toEqual({ week: 1, month: 2 });
      await visited(USER_EMAIL, 30);
      expect((await report()).people).toEqual({ week: 1, month: 1 });
    });

    it('while the counting is off for the person, the day is not kept', async () => {
      const features = t.app.get(FeaturesService);
      await features.set('FF_PUBLIC_SHELL_VISITS', { enabled: false });
      try {
        await t.signIn(USER_EMAIL);
        expect(await lastVisitOf(USER_EMAIL)).toBeUndefined();
      } finally {
        await features.set('FF_PUBLIC_SHELL_VISITS', { enabled: true });
      }
    });

    it('a failure to note the day does not stop the sign-in', async () => {
      const spy = vi
        .spyOn(t.app.get(FeaturesService), 'seenBy')
        .mockRejectedValue(new Error('no database'));
      try {
        expect((await t.signIn(USER_EMAIL)).accessToken).toBeTruthy();
      } finally {
        spy.mockRestore();
      }
    });
  });
});
