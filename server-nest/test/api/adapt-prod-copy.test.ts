import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

    expect(report.playersUserConverted).toBe(0);
    expect(report.recalculate.gamesChanged).toBe(0);
    expect(report.invalid).toEqual({});
    expect(report.stableAfterRecalculation).toBe(true);
    expect(
      JSON.stringify(
        await ctx.model('Game').find().sort({ _id: 1 }).lean().exec(),
      ),
    ).toBe(before);
  });

  it('converts the old form (user as a string) and repairs stale metadata, then is stable', async () => {
    const players = ctx.model('Player').collection;
    const some = await players.findOne({});
    await players.updateOne(
      { _id: some!._id },
      { $set: { user: String(some!.user.toString()) } },
    );
    const games = ctx.model('Game').collection;
    const game = await games.findOne({ status: 'published' });
    await games.updateOne(
      { _id: game!._id },
      { $set: { 'metadata.totalGoals': 999 } },
    );

    const report = await adaptToCurrentModel(ctx.app);

    expect(report.playersUserConverted).toBe(1);
    expect(report.recalculate.gamesChanged).toBe(1);
    expect(report.stableAfterRecalculation).toBe(true);
    const fixed = await players.findOne({ _id: some!._id });
    expect(typeof fixed!.user).not.toBe('string');

    const again = await adaptToCurrentModel(ctx.app);
    expect(again.playersUserConverted).toBe(0);
    expect(again.recalculate.gamesChanged).toBe(0);
  });

  it('renames the old forward code FRWD to FWD and keeps the points (S10.88)', async () => {
    const games = ctx.model('Game').collection;
    const pointsBefore = JSON.stringify(
      await ctx.model('Player').find().sort({ _id: 1 }).select('metadata').lean().exec(),
    );
    await games.updateMany(
      { 'statistics.position': 'FWD' },
      { $set: { 'statistics.$[row].position': 'FRWD' } },
      { arrayFilters: [{ 'row.position': 'FWD' }] },
    );
    await ctx.model('Player').collection.updateMany({ position: 'FWD' }, { $set: { position: 'FRWD' } });

    const report = await adaptToCurrentModel(ctx.app);

    expect(report.positionsMigrated.games).toBeGreaterThan(0);
    expect(report.positionsMigrated.players).toBeGreaterThan(0);
    expect(report.invalid).toEqual({});
    expect(await games.countDocuments({ 'statistics.position': 'FRWD' })).toBe(0);
    expect(
      JSON.stringify(
        await ctx.model('Player').find().sort({ _id: 1 }).select('metadata').lean().exec(),
      ),
    ).toBe(pointsBefore);
    expect((await adaptToCurrentModel(ctx.app)).positionsMigrated).toEqual({ players: 0, games: 0 });
  });

  it('reports a document that breaks the current schema by collection and field, never by value', async () => {
    const users = ctx.model('User').collection;
    const someUser = await users.findOne({});
    await users.updateOne(
      { _id: someUser!._id },
      { $set: { email: 'not-an-email-SECRET-VALUE' } },
    );

    const report = await adaptToCurrentModel(ctx.app);

    expect(report.invalid).toMatchObject({ User: { email: 1 } });
    expect(JSON.stringify(report)).not.toContain('SECRET-VALUE');
  });
});
