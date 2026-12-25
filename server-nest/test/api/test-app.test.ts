import { mongo } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestApp, type TestApp } from '../helpers/test-app';

describe('the app of a test', () => {
  let t: TestApp;
  let indexes: string[];

  beforeAll(async () => {
    // A slow base, as on a busy CI
    const { createIndex } = mongo.Collection.prototype;
    vi.spyOn(mongo.Collection.prototype, 'createIndex').mockImplementation(
      async function (this: mongo.Collection, ...args) {
        await new Promise(done => setTimeout(done, 100));
        return createIndex.apply(this, args);
      },
    );
    t = await createTestApp();
    // At once: without its unique index the base takes a duplicate
    const list = await t.model('Media').collection.indexes();
    indexes = list.map(i => String(i.name));
  });
  afterAll(() => t.close());

  it('is given out with its indexes built (S2.9)', () => {
    expect(indexes).toContain('hash_1');
  });
});
