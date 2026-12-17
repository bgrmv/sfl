// S4.4: the audit of the data finds broken references, values outside an enum,
// fields the schemas do not know and duplicates, and reports no values.
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { auditData } from '../../src/seed/data-audit';
import { createPlayers } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('data audit (S4.4)', () => {
  let t: TestApp;
  let report: Awaited<ReturnType<typeof auditData>>;
  const ghost = new Types.ObjectId();

  beforeAll(async () => {
    t = await createTestApp();
    const [a] = await createPlayers(t, 2);
    await t
      .model('Player')
      .collection.updateOne(
        { _id: new Types.ObjectId(a.id) },
        { $set: { userId: 'old-field', position: 'striker?' } },
      );
    await t.model('Player').collection.insertOne({
      nickname: a.nickname.toUpperCase(),
      metadata: {},
    });
    await t.model('Comment').collection.insertOne({
      gameId: ghost,
      authorName: 'Secret Name',
      text: 'Secret text',
      status: 'pending',
    });
    report = await auditData(t.app.get<Connection>(getConnectionToken()));
  });
  afterAll(() => t.close());

  it('profiles every collection with the share of each field', () => {
    expect(report.collections.players.count).toBeGreaterThanOrEqual(3);
    expect(report.collections.players.fields.nickname.share).toBe(1);
  });

  it('finds a field the schema does not know (userId instead of user)', () => {
    expect(report.collections.players.unknownFields).toContain('userId');
  });

  it('finds a broken reference and names the documents by id only', () => {
    const broken = report.brokenReferences.find(
      r => r.model === 'Comment' && r.path === 'gameId',
    );
    expect(broken).toMatchObject({ ref: 'Game', missing: 1 });
  });

  it('finds a value outside an enum, a duplicate nickname and a player without a user', () => {
    expect(report.outsideEnum).toContainEqual(
      expect.objectContaining({ model: 'Player', path: 'position' }),
    );
    expect(report.duplicates['players.nickname'].groups).toBe(1);
    expect(report.accounts.playersWithoutUser).toBe(1);
  });

  it('has no values of the documents in it', () => {
    const text = JSON.stringify(report);
    expect(text).not.toContain('Secret');
    expect(text).not.toContain('striker?');
    expect(text).not.toContain('old-field');
  });
});
