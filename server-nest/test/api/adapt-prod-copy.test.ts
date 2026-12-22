import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { adaptToCurrentModel } from '../../src/seed/adapt';
import { seedDev } from '../../src/seed/dev-seed';
import { createTestApp, type TestApp } from '../helpers/test-app';

// `pnpm db:pull-prod` brings a copy of production to the current model (ADR 0023)

describe('adaptToCurrentModel', { timeout: 180_000 }, () => {
  let ctx: TestApp;
  let mediaDir: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    mediaDir = mkdtempSync(join(tmpdir(), 'sfl-adapt-media-'));
    await seedDev(ctx.app, { mediaDir });
  });
  afterAll(async () => {
    await ctx.close();
    rmSync(mediaDir, { recursive: true, force: true });
  });

  it('changes nothing in a database that is already current', async () => {
    const before = JSON.stringify(
      await ctx.model('Game').find().sort({ _id: 1 }).lean().exec(),
    );
    const report = await adaptToCurrentModel(ctx.app);

    expect(report.recalculate.gamesChanged).toBe(0);
    expect(report.invalid).toEqual({});
    expect(report.stableAfterRecalculation).toBe(true);
    expect(
      JSON.stringify(
        await ctx.model('Game').find().sort({ _id: 1 }).lean().exec(),
      ),
    ).toBe(before);
  });

  it('repairs stale metadata, then is stable', async () => {
    const games = ctx.model('Game').collection;
    const game = await games.findOne({ status: 'published' });
    await games.updateOne(
      { _id: game!._id },
      { $set: { 'metadata.totalGoals': 999 } },
    );

    const report = await adaptToCurrentModel(ctx.app);

    expect(report.recalculate.gamesChanged).toBe(1);
    expect(report.stableAfterRecalculation).toBe(true);

    const again = await adaptToCurrentModel(ctx.app);
    expect(again.recalculate.gamesChanged).toBe(0);
  });

  it('renames the old forward code FRWD to FWD and keeps the points (S10.88)', async () => {
    const games = ctx.model('Game').collection;
    const pointsBefore = JSON.stringify(
      await ctx
        .model('Player')
        .find()
        .sort({ _id: 1 })
        .select('metadata')
        .lean()
        .exec(),
    );
    await games.updateMany(
      { 'statistics.position': 'FWD' },
      { $set: { 'statistics.$[row].position': 'FRWD' } },
      { arrayFilters: [{ 'row.position': 'FWD' }] },
    );
    await ctx
      .model('Player')
      .collection.updateMany(
        { position: 'FWD' },
        { $set: { position: 'FRWD' } },
      );

    const report = await adaptToCurrentModel(ctx.app);

    expect(report.positionsMigrated.games).toBeGreaterThan(0);
    expect(report.positionsMigrated.players).toBeGreaterThan(0);
    expect(report.invalid).toEqual({});
    expect(await games.countDocuments({ 'statistics.position': 'FRWD' })).toBe(
      0,
    );
    expect(
      JSON.stringify(
        await ctx
          .model('Player')
          .find()
          .sort({ _id: 1 })
          .select('metadata')
          .lean()
          .exec(),
      ),
    ).toBe(pointsBefore);
    expect((await adaptToCurrentModel(ctx.app)).positionsMigrated).toEqual({
      players: 0,
      games: 0,
    });
  });

  it('reports a document that breaks the current schema by collection and field, never by value', async () => {
    const users = ctx.model('User').collection;
    const someUser = await users.findOne({});
    await users.updateOne(
      { _id: someUser!._id },
      { $set: { email: 'not-an-email-SECRET-VALUE' } },
    );

    const warn = vi.spyOn(process, 'emitWarning');
    const report = await adaptToCurrentModel(ctx.app);

    expect(report.invalid).toMatchObject({ User: { email: 1 } });
    expect(JSON.stringify(report)).not.toContain('SECRET-VALUE');
    // The check uses validate(): validateSync() is deprecated and floods the output
    expect(JSON.stringify(warn.mock.calls)).not.toContain('validateSync');
    warn.mockRestore();
  });

  it('moves the old Google link to identities and drops passwords, as the rollout does (S8.19)', async () => {
    const adminRole = await ctx.model('Role').findOne({ name: 'ADMIN' }).lean();
    const users = ctx.model('User').collection;
    const admin = await users.findOne({ roles: adminRole._id });
    await users.updateOne(
      { _id: admin!._id },
      { $set: { googleSub: 'sub-of-owner', password: 'old-hash' } },
    );

    const report = await adaptToCurrentModel(ctx.app);

    expect(report.signInMigrated).toBe(true);
    const after = await users.findOne({ _id: admin!._id });
    expect(after).not.toHaveProperty('googleSub');
    expect(after).not.toHaveProperty('password');
    expect(after!.identities.map((i: { sub: string }) => i.sub)).toContain(
      'sub-of-owner',
    );
  });
});
