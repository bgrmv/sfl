import { describe, expect, it } from 'vitest';
import { assertDevDatabase } from './guard';

const ok = {
  url: 'mongodb://mongodb:27017/?replicaSet=rs0',
  dbName: 'sfl',
  stage: 'development',
  nodeEnv: 'development',
};

describe('assertDevDatabase', () => {
  it('lets the local database of the dev-container assist', () => {
    expect(() => assertDevDatabase(ok)).not.toThrow();
    expect(() =>
      assertDevDatabase({ ...ok, url: 'mongodb://localhost:27017' }),
    ).not.toThrow();
    expect(() =>
      assertDevDatabase({ ...ok, url: 'mongodb://127.0.0.1:27017/?x=1' }),
    ).not.toThrow();
  });

  it.each([
    ['production', { nodeEnv: 'production' }],
    ['another stage', { stage: 'production' }],
    ['no stage', { stage: undefined }],
    ['Atlas', { url: 'mongodb+srv://u:p@cluster.mongodb.net' }],
    ['a remote host', { url: 'mongodb://u:p@db.example.com:27017' }],
    ['a remote host among local ones', { url: 'mongodb://mongodb,evil.io' }],
    ['a look-alike host', { url: 'mongodb://mongodb.evil.io:27017' }],
    ['another database', { dbName: 'prod' }],
    ['no url', { url: undefined }],
  ])('refuses %s', (_name, patch) => {
    expect(() => assertDevDatabase({ ...ok, ...patch })).toThrow();
  });
});
