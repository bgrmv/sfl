// `pnpm db:pull-prod` (ADR 0023): a de-identified copy of production in the local database.
//
//   pnpm db:pull-prod   # asks the Atlas user, the password (hidden) and your email
//
// Access: scripts/prod-access.mjs (SFL_ATLAS_DB_PROD_UI_USER, SFL_ATLAS_DB_PROD_UI_PASSWORD,
// SFL_SITE_ADMIN_EMAIL from the environment, or asked; the password is never saved).
//
// 1. dumps the production database (reads only), 2. de-identifies the dump
// (.devcontainer/anonymize-dump.cjs; SFL_SITE_ADMIN_EMAIL keeps your account), 3. deletes the raw
// dump, 4. restores into the local `sfl` with --drop, 5. brings the data to the current model
// (server-nest `db:adapt`: migrations, recalculation, schema check). Run by the owner by hand.
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { askProdAccess } from './prod-access.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'mongodb']);
const LOCAL_DB = 'sfl';

function isLocalMongoUrl(url) {
  if (!url.startsWith('mongodb://')) return false;
  const hosts = url
    .replace(/^mongodb:\/\//, '')
    .replace(/^[^@/]*@/, '')
    .split(/[/?]/)[0]
    .split(',')
    .map(host => host.replace(/:\d+$/, '').toLowerCase());
  return hosts.length > 0 && hosts.every(host => LOCAL_HOSTS.has(host));
}

/** Checks the environment before anything is downloaded. Messages never hold a URL. */
export function planPullProd(env, now = new Date()) {
  if (!env.SFL_PROD_URI) {
    throw new Error(
      'no access to production (SFL_ATLAS_DB_PROD_UI_USER, SFL_ATLAS_DB_PROD_UI_PASSWORD)',
    );
  }
  if (isLocalMongoUrl(env.SFL_PROD_URI)) {
    throw new Error(
      'the production database must be remote, this one is local',
    );
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('refuses to run with NODE_ENV=production');
  }
  if (env.STAGE !== 'development') {
    throw new Error('needs STAGE=development');
  }
  if (!env.DATABASE_URL || !isLocalMongoUrl(env.DATABASE_URL)) {
    throw new Error('the target DATABASE_URL must be a local mongodb:// URL');
  }
  if (env.DATABASE_DB !== LOCAL_DB) {
    throw new Error(`the target database must be "${LOCAL_DB}"`);
  }
  const stamp = now
    .toISOString()
    .slice(0, 16)
    .replace('T', '-')
    .replace(':', '');
  const base = join(ROOT, '_dumps', `prod-${stamp}`);
  return {
    prodDb: env.SFL_PROD_DB || 'prod',
    localDb: LOCAL_DB,
    rawDir: `${base}-raw`,
    anonDir: `${base}-anonymized`,
  };
}

function step(title, command, args, env) {
  console.log(`\n== ${title}`);
  const result = spawnSync(command, args, { cwd: ROOT, env, stdio: 'inherit' });
  if (result.status !== 0) {
    throw new Error(`step failed: ${title}`);
  }
}

async function main() {
  try {
    process.loadEnvFile(join(ROOT, 'server-nest', '.env'));
  } catch {
    // no .env: the environment must hold the settings
  }
  const access = await askProdAccess(process.env);
  const env = {
    ...process.env,
    SFL_PROD_URI: access.uri,
    SFL_PROD_DB: process.env.SFL_PROD_DB || access.prodDb,
    SFL_SITE_ADMIN_EMAIL: access.adminEmail || '',
  };
  const plan = planPullProd(env);
  const base = {
    ...env,
    SFL_PROD_URI: '',
    SFL_ATLAS_DB_PROD_UI_PASSWORD: '',
  };
  const local = { ...base, DATABASE_DB: plan.localDb };
  const prod = {
    ...base,
    DATABASE_URL: env.SFL_PROD_URI,
    DATABASE_DB: plan.prodDb,
  };

  step(
    'dump of production (read only)',
    'node',
    ['.devcontainer/db-dump.cjs', plan.rawDir],
    prod,
  );
  try {
    step(
      'de-identify',
      'node',
      ['.devcontainer/anonymize-dump.cjs', plan.rawDir, plan.anonDir],
      local,
    );
  } finally {
    // The raw dump holds real emails and hashes: it does not stay on the disk
    rmSync(plan.rawDir, { recursive: true, force: true });
  }
  step(
    'restore into the local database',
    'node',
    ['.devcontainer/db-restore.cjs', plan.anonDir, '--drop'],
    local,
  );
  step(
    'bring the data to the current model',
    'pnpm',
    ['--filter', './server-nest', 'run', 'db:adapt'],
    local,
  );
  console.log(`\nDone. De-identified copy: ${plan.anonDir}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(`db:pull-prod: ${error.message}`);
    process.exit(1);
  });
}
