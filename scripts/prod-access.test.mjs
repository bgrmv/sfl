// Run by `pnpm check` (step pull-prod) with `node --test`.
// Access to production for `backup:prod` and `db:pull-prod`: what is asked, what is kept.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { prodAccess, prodUri, rememberable } from './prod-access.mjs';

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

  it('lists what to ask: the user, the password, the host, the email', () => {
    assert.deepEqual(
      prodAccess({}, {}).missing.map(m => m.key),
      ['user', 'password', 'host', 'prodDb', 'adminEmail'],
    );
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

  it('the age key is asked only for a backup', () => {
    assert.ok(
      !prodAccess(env, saved).missing.some(m => m.key === 'ageRecipient'),
    );
    assert.deepEqual(
      prodAccess(env, saved, { backup: true }).missing.map(m => m.key),
      ['ageRecipient'],
    );
    // and a backup never asks the email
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
