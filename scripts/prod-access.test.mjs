// Run by `pnpm check` (step pull-prod) with `node --test`.
// Access to production for `db:backup-prod` and `db:pull-prod`: what is asked, what is kept.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  PROD_DEFAULTS,
  ageIdentity,
  prodAccess,
  prodUri,
  rememberable,
  staleSettings,
} from './prod-access.mjs';

describe('prodUri', () => {
  it('builds the Atlas connection string from the user, the password and the host', () => {
    assert.equal(
      prodUri({
        user: 'reader',
        password: 'p@ss:/w?rd',
        host: 'cl0.ab1.mongodb.net',
      }),
      'mongodb+srv://reader:p%40ss%3A%2Fw%3Frd@cl0.ab1.mongodb.net/',
    );
  });

  it('takes a host pasted as a whole connection string', () => {
    assert.equal(
      prodUri({
        user: 'u',
        password: 'p',
        host: 'mongodb+srv://readonly:<db_password>@sflcluster0.yws07sn.mongodb.net/prod',
      }),
      'mongodb+srv://u:p@sflcluster0.yws07sn.mongodb.net/',
    );
  });

  it('takes a host pasted with the scheme or a slash', () => {
    assert.equal(
      prodUri({
        user: 'u',
        password: 'p',
        host: ' mongodb+srv://cl0.mongodb.net/ ',
      }),
      'mongodb+srv://u:p@cl0.mongodb.net/',
    );
  });
});

describe('prodAccess', () => {
  const env = {
    SFL_ATLAS_DB_PROD_UI_USER: 'reader',
    SFL_ATLAS_DB_PROD_UI_PASSWORD: 'secret',
    SFL_SITE_ADMIN_EMAIL: 'Admin@Example.com',
  };
  const saved = { host: 'cl0.mongodb.net', prodDb: 'prod' };

  it('needs nothing when the variables and the saved settings hold it all', () => {
    const access = prodAccess(env, saved);
    assert.deepEqual(access.missing, []);
    assert.equal(access.adminEmail, 'admin@example.com');
    assert.equal(access.prodDb, 'prod');
  });

  it('asks only the password and the email: the rest has the league defaults', () => {
    const access = prodAccess({}, {});
    assert.deepEqual(
      access.missing.map(m => m.key),
      ['password', 'adminEmail'],
    );
    assert.equal(access.user, 'readonly');
    assert.equal(access.host, PROD_DEFAULTS.host);
    assert.equal(access.prodDb, 'prod');
  });

  it('a backup asks only the password: the public age key is known', () => {
    const access = prodAccess({}, {}, { backup: true });
    assert.deepEqual(
      access.missing.map(m => m.key),
      ['password'],
    );
    assert.match(access.ageRecipient, /^age1/);
    const ready = prodAccess(
      { SFL_ATLAS_DB_PROD_UI_PASSWORD: 'secret' },
      {},
      { backup: true },
    );
    assert.equal(
      ready.uri,
      `mongodb+srv://readonly:secret@${PROD_DEFAULTS.host}/`,
    );
  });

  it('a saved or given value wins over the default; an empty answer is not kept', () => {
    assert.equal(
      prodAccess({}, { host: 'other.mongodb.net' }).host,
      'other.mongodb.net',
    );
    assert.equal(prodAccess({ SFL_PROD_DB: 'sfl' }, {}).prodDb, 'sfl');
    assert.deepEqual(rememberable({ host: '', prodDb: ' ' }), {});
  });

  it('the public age key of the code wins over a saved one: a changed key is not lost', () => {
    const access = prodAccess(
      {},
      { ageRecipient: 'age1oldkey' },
      { backup: true },
    );
    assert.equal(access.ageRecipient, PROD_DEFAULTS.ageRecipient);
    assert.equal(
      prodAccess(
        { SFL_BACKUP_AGE_RECIPIENT: 'age1fromenv' },
        { ageRecipient: 'age1oldkey' },
        { backup: true },
      ).ageRecipient,
      'age1fromenv',
    );
  });

  it('names a saved public age key that differs from the code, so it can be removed', () => {
    assert.deepEqual(staleSettings({ ageRecipient: 'age1oldkey' }), [
      'ageRecipient',
    ]);
    assert.deepEqual(
      staleSettings({ ageRecipient: PROD_DEFAULTS.ageRecipient }),
      [],
    );
    assert.deepEqual(staleSettings({ host: 'other.mongodb.net' }), []);
  });

  it('asks the password hidden and never offers to keep it', () => {
    const password = prodAccess({}, {}).missing.find(m => m.key === 'password');
    assert.equal(password.secret, true);
    assert.deepEqual(
      rememberable({ user: 'u', password: 'p', host: 'h', adminEmail: 'e' }),
      {
        host: 'h',
        adminEmail: 'e',
      },
    );
  });

  it('a backup never asks the email', () => {
    assert.ok(
      !prodAccess({}, {}, { backup: true }).missing.some(
        m => m.key === 'adminEmail',
      ),
    );
  });

  it('the old SFL_PROD_URI still works and needs no user, password or host', () => {
    const access = prodAccess(
      {
        SFL_PROD_URI: 'mongodb+srv://u:p@cl0.mongodb.net/',
        SFL_SITE_ADMIN_EMAIL: 'a@b.c',
      },
      { prodDb: 'prod' },
    );
    assert.deepEqual(access.missing, []);
    assert.equal(access.uri, 'mongodb+srv://u:p@cl0.mongodb.net/');
  });
});

describe('ageIdentity', () => {
  it('takes the path from the environment before the saved one', () => {
    assert.equal(
      ageIdentity(
        { SFL_BACKUP_AGE_IDENTITY: '/keys/a.txt' },
        { ageIdentity: '/keys/b.txt' },
        () => true,
      ),
      '/keys/a.txt',
    );
  });

  it('falls back to the saved path and expands ~', () => {
    const path = join(homedir(), 'k.txt');
    assert.equal(
      ageIdentity({}, { ageIdentity: '~/k.txt' }, p => p === path),
      path,
    );
  });

  it('is empty when the file is gone, so the script asks again', () => {
    assert.equal(
      ageIdentity({}, { ageIdentity: '/gone.txt' }, () => false),
      '',
    );
  });
});
