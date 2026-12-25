// S13.8: the statistics of the league are calculated once for everybody and again
// only when a game changes; the heavy public routes have a limit of their own.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { seedDev } from '../../src/seed/dev-seed';
import { createTestApp, type TestApp } from '../helpers/test-app';

describe(
  'GET /stats/players is calculated once (S13.8)',
  { timeout: 180_000 },
  () => {
    let t: TestApp;
    let mediaDir: string;
    const tokens: Record<string, string> = {};

    beforeAll(async () => {
      t = await createTestApp();
      mediaDir = mkdtempSync(join(tmpdir(), 'sfl-stats-cache-'));
      await seedDev(t.app, { mediaDir });
      // The seed replaces the accounts, so the tokens of the test app are void
      for (const key of ['ADMIN', 'MODERATOR', 'MODERATOR-2']) {
        const role = await t
          .model('Role')
          .findOne({ name: key.split('-')[0] })
          .lean();
        const email = `cache-${key.toLowerCase()}@sfl.test`;
        await t.model('User').create({ email, name: key, roles: [role._id] });
        tokens[key] = (await t.signIn(email)).accessToken;
      }
    });
    afterAll(async () => {
      await t.close();
      rmSync(mediaDir, { recursive: true, force: true });
    });

    const range = async (
      query: Record<string, string> = {},
      token?: string,
    ) => {
      const req = t.api().get('/rest/stats/players').query(query);
      const res = await (token
        ? req.set('Authorization', `Bearer ${token}`)
        : req);
      expect(res.status).toBe(200);
      return res.body.data;
    };
    const as = (key: string, method: 'post' | 'delete', path: string) =>
      t
        .api()
        [method](`/rest${path}`)
        .set('Authorization', `Bearer ${tokens[key]}`);

    /** How many times the games are read while `work` runs. */
    async function gameReads(work: () => Promise<unknown>) {
      const find = vi.spyOn(t.model('Game'), 'find');
      try {
        await work();
        return find.mock.calls.length;
      } finally {
        find.mockRestore();
      }
    }

    const aPublished = () =>
      t.model('Game').findOne({ status: 'published', deletedAt: null }).lean();
    const revoke = async () => {
      const game = await aPublished();
      const res = await as('ADMIN', 'post', `/games/${game._id}/revoke`).send({
        reason: 'a test of the cache',
      });
      expect(res.status).toBeLessThan(300);
      return String(game._id);
    };

    it('reads the games once for any period, with the same answer', async () => {
      const first = await range();
      const reads = await gameReads(async () => {
        expect(await range()).toEqual(first);
        await range({ from: '2027-1', to: '2027-53' });
        await range({ from: '2026-1', to: '2026-53' });
      });
      expect(reads).toBe(0);
    });

    it('visitors who come at once share one calculation', async () => {
      await revoke();
      const reads = await gameReads(() =>
        Promise.all(Array.from({ length: 8 }, () => range())),
      );
      expect(reads).toBe(1);
    });

    it('a revoked game leaves the statistics at once and comes back when published', async () => {
      const before = await range();
      const id = await revoke();
      expect((await range()).games).toBe(before.games - 1);

      // The first vote is of the creator, the second one of another person
      const game = await t.model('Game').findById(id).lean();
      const creator = await t
        .model('User')
        .findOne({ email: 'cache-moderator@sfl.test' })
        .lean();
      await t
        .model('Game')
        .updateOne({ _id: game._id }, { createdBy: String(creator._id) });
      for (const key of ['MODERATOR', 'MODERATOR-2']) {
        const res = await as(key, 'post', `/games/${id}/confirm`);
        expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
      }
      expect((await range()).games).toBe(before.games);
    });

    it('a restored game counts at once', async () => {
      const game = await aPublished();
      const before = await range();
      await t
        .model('Game')
        .updateOne({ _id: game._id }, { deletedAt: new Date() });
      // Written past the API: a recalculation of the games drops what is kept
      const run = await as(
        'ADMIN',
        'post',
        '/migrations/recalculate-games',
      ).send({ apply: true });
      expect(run.status).toBeLessThan(300);
      expect((await range()).games).toBe(before.games - 1);

      const res = await as('ADMIN', 'post', `/games/${game._id}/restore`);
      expect(res.status).toBeLessThan(300);
      expect((await range()).games).toBe(before.games);
    });

    it('never keeps the person: a changed name shows at once', async () => {
      const [player] = (await range()).players;
      const { user } = await t.model('Player').findById(player.id).lean();
      await t.model('User').updateOne({ _id: user }, { name: 'Renamed' });
      const after = (await range()).players.find(
        (p: any) => p.id === player.id,
      );
      expect(after.user.name).toBe('Renamed');
    });

    it('the drafts of the staff do not get into the answer of a visitor', async () => {
      await revoke();
      const guest = await range();
      const staff = await range({ drafts: '1' }, tokens.MODERATOR);
      expect(staff.drafts).toBeGreaterThan(0);
      expect(await range()).toEqual(guest);
    });
  },
);

describe('the heavy public routes have their own limit (S13.8)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({ STATS_LIMIT: '3', STATS_WINDOW_SEC: '60' });
    t.app.getHttpAdapter().getInstance().set('trust proxy', true);
  });
  afterAll(() => t.close());

  let address = 0;
  const statuses = async (paths: string[]) => {
    const from = `10.8.0.${++address}`;
    const all: number[] = [];
    for (const path of paths)
      all.push(
        (await t.api().get(`/rest${path}`).set('X-Forwarded-For', from)).status,
      );
    return all;
  };

  it.each(['/stats/players', '/players?includeMetadata=true'])(
    '%s answers 429 past the limit',
    async path => {
      expect(await statuses([path, path, path, path])).toEqual([
        200, 200, 200, 429,
      ]);
    },
  );

  it.each([
    ['/stats/players', '/stats/players/', '/STATS/players'],
    [
      '/players?includeMetadata=true',
      '/players/?includeMetadata=true',
      '/PLAYERS?includeMetadata=true',
    ],
  ])('%s is one route, however its address is written', async (...forms) => {
    const all = await statuses([...forms, forms[0], forms[1]]);
    expect(all.slice(0, 3)).not.toContain(429);
    expect(all.slice(3)).toEqual([429, 429]);
  });

  it('the list of players without the statistics is not limited by it', async () => {
    const path = '/players?includeMetadata=false';
    expect(await statuses([path, path, path, path, path])).toEqual([
      200, 200, 200, 200, 200,
    ]);
  });
});
