// Shared helpers for seed.cjs, db-dump.cjs and db-restore.cjs.
//
// Outside production nothing writes to a remote database (ADR 0023): connect() takes
// the kind of access of the script and refuses a remote URL (Atlas, any host that is not
// the dev-container) unless the script only reads.
const { createRequire } = require('node:module');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const ROOT = join(__dirname, '..');
// mongoose is a dependency of server-nest, not of the repo root
const mongoose = createRequire(join(ROOT, 'server-nest', 'package.json'))(
  'mongoose',
);

function readEnv() {
  const file = join(ROOT, 'server-nest', '.env');
  const env = {};
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
      if (match) env[match[1]] = match[2];
    }
  }
  return {
    url:
      process.env.DATABASE_URL || env.DATABASE_URL || 'mongodb://mongodb:27017',
    db: process.env.DATABASE_DB || env.DATABASE_DB || 'sfl',
  };
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'mongodb']);

// The same rule as server-nest/src/shared/utils/local-database.ts (pinned by a test)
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

// access: 'local' (default, writes, local only), 'read' (a remote read is fine, the dump),
// 'remote-write' (a script that gets an explicit remote URL, needs SFL_ALLOW_REMOTE_DB=1)
function assertDatabaseAccess(url, access = 'local', env = process.env) {
  if (isLocalMongoUrl(url) || access === 'read') return;
  if (access === 'remote-write' && env.SFL_ALLOW_REMOTE_DB === '1') return;
  throw new Error(
    access === 'remote-write'
      ? 'This script changes a remote database: set SFL_ALLOW_REMOTE_DB=1 for this one command'
      : `This script only runs on a local MongoDB (${[...LOCAL_HOSTS].join(', ')}), not on Atlas or a remote host`,
  );
}

async function connect({ access = 'local' } = {}) {
  const { url, db } = readEnv();
  assertDatabaseAccess(url, access);
  await mongoose.connect(url, { dbName: db });
  return { db: mongoose.connection.db, dbName: db };
}

function run(main) {
  main()
    .catch(error => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = {
  ROOT,
  mongoose,
  EJSON: mongoose.mongo.BSON.EJSON,
  connect,
  run,
  isLocalMongoUrl,
  assertDatabaseAccess,
};
