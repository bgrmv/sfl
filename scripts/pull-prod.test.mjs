// Run by `pnpm check` (step pull-prod) with `node --test`.
// `pnpm db:pull-prod` (ADR 0023): the checks before anything is downloaded.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { planPullProd } from './pull-prod.mjs';

const ATLAS = 'mongodb+srv://reader:secret@cluster.mongodb.net';
const LOCAL = 'mongodb://mongodb:27017/?replicaSet=rs0';
const env = (extra = {}) => ({
  SFL_PROD_URI: ATLAS,
  DATABASE_URL: LOCAL,
  DATABASE_DB: 'sfl',
  STAGE: 'development',
  ...extra,
});

describe('planPullProd', () => {
  it('plans the dump of the prod database into the local one', () => {
    const plan = planPullProd(env(), new Date('2026-12-06T10:15:00Z'));
    assert.equal(plan.prodDb, 'prod');
    assert.equal(plan.localDb, 'sfl');
    assert.match(plan.rawDir, /_dumps\/prod-2026-12-06-1015-raw$/);
    assert.match(plan.anonDir, /_dumps\/prod-2026-12-06-1015-anonymized$/);
  });

  it('takes the name of the prod database from SFL_PROD_DB', () => {
    assert.equal(planPullProd(env({ SFL_PROD_DB: 'sfl' })).prodDb, 'sfl');
  });

  it('refuses to run without the read-only connection string', () => {
    assert.throws(
      () => planPullProd(env({ SFL_PROD_URI: '' })),
      /SFL_ATLAS_DB_PROD_UI_USER/,
    );
  });

  it('refuses a local source: there is nothing to pull', () => {
    assert.throws(() => planPullProd(env({ SFL_PROD_URI: LOCAL })), /remote/);
  });

  it('refuses a target that is not the local dev database', () => {
    assert.throws(() => planPullProd(env({ DATABASE_URL: ATLAS })), /local/);
    assert.throws(() => planPullProd(env({ DATABASE_DB: 'prod' })), /"sfl"/);
    assert.throws(
      () => planPullProd(env({ STAGE: 'production' })),
      /development/,
    );
    assert.throws(
      () => planPullProd(env({ NODE_ENV: 'production' })),
      /NODE_ENV/,
    );
  });

  it('never puts a connection string into an error', () => {
    for (const bad of [
      { DATABASE_URL: ATLAS },
      { SFL_PROD_URI: LOCAL },
      { DATABASE_DB: 'prod' },
    ]) {
      assert.throws(
        () => planPullProd(env(bad)),
        error => {
          assert.doesNotMatch(error.message, /secret|cluster/);
          return true;
        },
      );
    }
  });
});
