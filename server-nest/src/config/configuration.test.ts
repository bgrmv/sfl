import { readFile } from 'node:fs/promises';

import configuration from './configuration';

const ENV = {
  STAGE: 'test',
  DATABASE_URL: 'mongodb://localhost:27017',
  DATABASE_DB: 'sfl',
  CLIENT_HOSTNAME: 'http://localhost',
  CLIENT_PORT: '4200',
  ACCESS_TOKEN_SECRET: 'a'.repeat(64),
  REFRESH_TOKEN_SECRET: 'b'.repeat(64),
};

describe('configuration: JWT secrets (S8.12, S13.3)', () => {
  const before = { ...process.env };
  afterEach(() => {
    process.env = { ...before };
  });

  const load = (overrides: Record<string, string> = {}) => {
    process.env = { ...before, ...ENV, ...overrides };
    return configuration();
  };

  it('accepts two different secrets of 64 characters', () => {
    expect(load().ACCESS_TOKEN_SECRET).toBe(ENV.ACCESS_TOKEN_SECRET);
  });

  it('takes an address of the site, not a page or a bare name (S10.78)', () => {
    const PUBLIC_URL = 'https://sfl.example';
    expect(load({ PUBLIC_URL }).PUBLIC_URL).toBe(PUBLIC_URL);
    for (const wrong of ['sfl.example', `${PUBLIC_URL}/home`, 'ftp://x']) {
      expect(() => load({ PUBLIC_URL: wrong })).toThrow(/PUBLIC_URL/);
    }
  });

  it('refuses a short access secret', () => {
    expect(() => load({ ACCESS_TOKEN_SECRET: 'a'.repeat(63) })).toThrow(
      /at least 64/,
    );
  });

  it('refuses a short refresh secret', () => {
    expect(() => load({ REFRESH_TOKEN_SECRET: 'b'.repeat(63) })).toThrow(
      /at least 64/,
    );
  });

  it('refuses the same secret for both tokens', () => {
    expect(() =>
      load({
        ACCESS_TOKEN_SECRET: 'c'.repeat(64),
        REFRESH_TOKEN_SECRET: 'c'.repeat(64),
      }),
    ).toThrow(/different/);
  });

  it('does not put a secret into the message', () => {
    expect(() => load({ ACCESS_TOKEN_SECRET: 'sEcReT' })).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining('sEcReT'),
      }),
    );
  });
});

describe('configuration: the database outside production (ADR 0023)', () => {
  const before = { ...process.env };
  afterEach(() => {
    process.env = { ...before };
  });

  const load = (overrides: Record<string, string>) => {
    process.env = { ...before, ...ENV, ...overrides };
    return configuration();
  };

  it('refuses Atlas when NODE_ENV is not production', () => {
    expect(() =>
      load({
        NODE_ENV: 'development',
        DATABASE_URL: 'mongodb+srv://u:p@cluster.mongodb.net',
      }),
    ).toThrow(/local/);
  });

  it('lets production use a remote database', () => {
    expect(
      load({
        NODE_ENV: 'production',
        DATABASE_URL: 'mongodb+srv://u:p@cluster.mongodb.net',
      }).DATABASE_URL,
    ).toContain('mongodb+srv');
  });
});

describe('configuration: dumps (S6.10, S6.12)', () => {
  const before = { ...process.env };
  afterEach(() => {
    process.env = { ...before };
  });

  const load = (overrides: Record<string, string> = {}) => {
    process.env = { ...before, ...ENV, ...overrides };
    return configuration();
  };

  it('is off by default: 35 of the schedule and 15 others, to the key of the owner', async () => {
    const env = load();
    expect(env).toMatchObject({
      BACKUP_ENABLED: false,
      BACKUP_KEEP_SCHEDULED: 35,
      BACKUP_KEEP_OTHER: 15,
      BACKUP_VERIFY_URL: '',
    });
    // The manual backup and the server encrypt to one key (scripts/prod-access.mjs)
    const access = await readFile('../scripts/prod-access.mjs', 'utf8');
    expect(access).toContain(env.BACKUP_AGE_RECIPIENT);
  });

  it.each(['0', '-1', '1.5'])('refuses to keep %s dumps', keep => {
    expect(() => load({ BACKUP_KEEP_OTHER: keep })).toThrow(
      /BACKUP_KEEP_OTHER/,
    );
  });
});
