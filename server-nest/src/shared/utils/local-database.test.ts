import { describe, expect, it } from 'vitest';
import { assertLocalDatabase, isLocalMongoUrl } from './local-database';

describe('isLocalMongoUrl', () => {
  it.each([
    'mongodb://mongodb:27017/?replicaSet=rs0',
    'mongodb://localhost:27017',
    'mongodb://127.0.0.1:27017/?x=1',
    'mongodb://[::1]:27017',
    'mongodb://u:p@localhost:27017',
    'mongodb://localhost:27017,mongodb:27018',
  ])('accepts %s', url => {
    expect(isLocalMongoUrl(url)).toBe(true);
  });

  it.each([
    '',
    'mongodb+srv://u:p@cluster.mongodb.net',
    'mongodb://u:p@db.example.com:27017',
    'mongodb://mongodb,evil.io',
    'mongodb://mongodb.evil.io:27017',
    'mongodb://localhost@evil.io:27017',
  ])('refuses %j', url => {
    expect(isLocalMongoUrl(url)).toBe(false);
  });
});

describe('assertLocalDatabase', () => {
  const atlas = 'mongodb+srv://user:secret@cluster.mongodb.net';

  it('lets production use any database', () => {
    expect(() => assertLocalDatabase(atlas, 'production')).not.toThrow();
  });

  it('lets a non-production run use a local database', () => {
    expect(() =>
      assertLocalDatabase('mongodb://mongodb:27017', 'development'),
    ).not.toThrow();
    expect(() =>
      assertLocalDatabase('mongodb://127.0.0.1:5555', 'test'),
    ).not.toThrow();
    expect(() =>
      assertLocalDatabase('mongodb://mongodb:27017', undefined),
    ).not.toThrow();
  });

  it('refuses a remote database outside production, without leaking the URL', () => {
    for (const nodeEnv of ['development', 'test', undefined]) {
      expect(() => assertLocalDatabase(atlas, nodeEnv)).toThrow(
        expect.objectContaining({
          message: expect.not.stringMatching(/secret|cluster/),
        }),
      );
    }
  });
});
