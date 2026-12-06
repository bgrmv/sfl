import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

// .devcontainer/db.cjs refuses a remote database unless the script only reads (ADR 0023)

const { assertDatabaseAccess, isLocalMongoUrl } = createRequire(
  import.meta.url,
)('../../../.devcontainer/db.cjs');

const atlas = 'mongodb+srv://user:secret@cluster.mongodb.net';
const local = 'mongodb://mongodb:27017/?replicaSet=rs0';

describe('db.cjs isLocalMongoUrl', () => {
  it('is the same rule as the server (src/shared/utils/local-database.ts)', () => {
    expect(isLocalMongoUrl(local)).toBe(true);
    expect(isLocalMongoUrl('mongodb://localhost:27017')).toBe(true);
    expect(isLocalMongoUrl(atlas)).toBe(false);
    expect(isLocalMongoUrl('mongodb://mongodb,evil.io')).toBe(false);
    expect(isLocalMongoUrl('mongodb://mongodb.evil.io:27017')).toBe(false);
    expect(isLocalMongoUrl('mongodb://localhost@evil.io:27017')).toBe(false);
  });
});

describe('db.cjs assertDatabaseAccess', () => {
  it('lets every kind of access use the local database', () => {
    for (const access of ['local', 'read', 'remote-write']) {
      expect(() => assertDatabaseAccess(local, access, {})).not.toThrow();
    }
  });

  it('lets a read-only script read a remote database', () => {
    expect(() => assertDatabaseAccess(atlas, 'read', {})).not.toThrow();
  });

  it('refuses a writing script on a remote database', () => {
    expect(() => assertDatabaseAccess(atlas, 'local', {})).toThrow(/local/);
    expect(() => assertDatabaseAccess(atlas, 'remote-write', {})).toThrow(
      /SFL_ALLOW_REMOTE_DB/,
    );
  });

  it('lets a script that works on a named remote database through with the explicit flag', () => {
    expect(() =>
      assertDatabaseAccess(atlas, 'remote-write', { SFL_ALLOW_REMOTE_DB: '1' }),
    ).not.toThrow();
    // the flag does not open a script that never asked for remote access
    expect(() =>
      assertDatabaseAccess(atlas, 'local', { SFL_ALLOW_REMOTE_DB: '1' }),
    ).toThrow();
  });

  it('does not put the URL into the message', () => {
    expect(() => assertDatabaseAccess(atlas, 'local', {})).toThrow(
      expect.objectContaining({
        message: expect.not.stringMatching(/secret|cluster/),
      }),
    );
  });
});
