// Access to production for `pnpm db:backup-prod` and `pnpm db:pull-prod`, and the path of the
// age private key for `pnpm db:backup-verify` (runbooks mongo-backup.md, development.md). What is not in the environment is asked in the terminal:
//
//   SFL_ATLAS_DB_PROD_UI_USER       Atlas database user (read only)
//   SFL_ATLAS_DB_PROD_UI_PASSWORD   its password: asked hidden, never saved
//   SFL_SITE_ADMIN_EMAIL            your Google address: your account stays whole in a copy
//
// The settings that are not secret (the host of the cluster, the name of the database, the
// email, the public age key) are kept after the first answer in ~/.config/sfl/prod.json,
// outside the repository. The old SFL_PROD_URI still works instead of user, password and host.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';

export const SETTINGS_FILE = join(homedir(), '.config', 'sfl', 'prod.json');

// The league's own production: none of these is a secret (the user has no rights without
// its password, the host is in every connection string, the age key is the public half)
export const PROD_DEFAULTS = {
  user: 'readonly',
  host: 'sflcluster0.yws07sn.mongodb.net',
  prodDb: 'prod',
  ageRecipient:
    'age15x4tdwahdlmvlcd4c4j3aht59v043lztf77df9jv9zxct4v455eqwn36sr',
};

const QUESTIONS = {
  user: {
    label: 'Atlas database user (read only)',
    env: 'SFL_ATLAS_DB_PROD_UI_USER',
  },
  password: {
    label: 'Atlas password',
    env: 'SFL_ATLAS_DB_PROD_UI_PASSWORD',
    secret: true,
  },
  host: {
    label: 'Atlas cluster host (cluster0.xxxxx.mongodb.net)',
    saved: true,
  },
  prodDb: {
    label: 'Name of the production database',
    saved: true,
  },
  adminEmail: {
    label: 'Your Google email (your account stays whole in the copy)',
    env: 'SFL_SITE_ADMIN_EMAIL',
    saved: true,
  },
  ageRecipient: {
    label: 'Public age key of the backups (age1...)',
    env: 'SFL_BACKUP_AGE_RECIPIENT',
    saved: true,
    // A changed key in the code must not be shadowed by an old saved one: the backup
    // would be encrypted to a key whose private half is gone
    codeWins: true,
  },
};

/** Saved settings that differ from the code and are no longer used, to remove from the file. */
export const staleSettings = saved =>
  Object.keys(QUESTIONS).filter(
    key =>
      QUESTIONS[key].codeWins &&
      saved[key]?.trim() &&
      PROD_DEFAULTS[key] &&
      saved[key].trim() !== PROD_DEFAULTS[key],
  );

const cleanHost = host =>
  host
    .trim()
    .replace(/^mongodb(\+srv)?:\/\//, '')
    .replace(/^[^@/]*@/, '')
    .replace(/\/.*$/, '');

/** The connection string; the user and the password are encoded, so any character is fine. */
export function prodUri({ user, password, host }) {
  return `mongodb+srv://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${cleanHost(host)}/`;
}

/** What is known from the environment and the saved settings, and what is still to ask. */
export function prodAccess(env, saved, { backup = false } = {}) {
  const value = key => {
    const q = QUESTIONS[key];
    return (
      (q.env && env[q.env]?.trim()) ||
      (key === 'prodDb' && env.SFL_PROD_DB?.trim()) ||
      (q.codeWins && PROD_DEFAULTS[key]) ||
      (q.saved && saved[key]?.trim()) ||
      PROD_DEFAULTS[key] ||
      ''
    );
  };
  const keys = [
    ...(env.SFL_PROD_URI ? [] : ['user', 'password', 'host']),
    'prodDb',
    // The email keeps your account in a copy; a backup does not need it
    ...(backup ? ['ageRecipient'] : ['adminEmail']),
  ];
  const known = Object.fromEntries(keys.map(key => [key, value(key)]));
  const missing = keys
    .filter(key => !known[key])
    .map(key => ({ key, ...QUESTIONS[key] }));
  return {
    missing,
    ...known,
    adminEmail: known.adminEmail?.toLowerCase(),
    uri: env.SFL_PROD_URI || (missing.length ? '' : prodUri(known)),
  };
}

/** Only what is not secret is written to the settings file. */
export function rememberable(answers) {
  return Object.fromEntries(
    Object.entries(answers).filter(
      ([key, value]) => QUESTIONS[key]?.saved && value?.trim(),
    ),
  );
}

function readSettings() {
  try {
    return existsSync(SETTINGS_FILE)
      ? JSON.parse(readFileSync(SETTINGS_FILE, 'utf8'))
      : {};
  } catch {
    return {};
  }
}

/** A line read without echo: the password does not appear on the screen or in the history. */
async function askHidden(label) {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: true,
  });
  const write = rl._writeToOutput?.bind(rl);
  rl._writeToOutput = text => {
    if (text.includes(label)) write?.(text);
  };
  try {
    return (await rl.question(`${label}: `)).trim();
  } finally {
    rl.close();
    process.stdout.write('\n');
  }
}

/**
 * The path of the age private key for `db:backup-verify`: from SFL_BACKUP_AGE_IDENTITY or the
 * settings; empty when unknown or the file is gone. A path, not the key: it may be kept.
 */
export function ageIdentity(env, saved, exists = existsSync) {
  for (const path of [env.SFL_BACKUP_AGE_IDENTITY, saved.ageIdentity]) {
    const clean = expandHome(path?.trim() ?? '');
    if (clean && exists(clean)) return clean;
  }
  return '';
}

export const expandHome = path =>
  path === '~' || path.startsWith('~/') ? join(homedir(), path.slice(1)) : path;

/** Asks the path of the private key once and keeps it; the key itself is never read here. */
export async function askAgeIdentity(env = process.env) {
  const saved = readSettings();
  const known = ageIdentity(env, saved);
  if (known) return known;
  if (!process.stdin.isTTY)
    throw new Error('not in a terminal: set SFL_BACKUP_AGE_IDENTITY');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = expandHome(
    (await rl.question('Path to the age private key file: ')).trim(),
  );
  rl.close();
  if (!answer || !existsSync(answer))
    throw new Error(`no such file: ${answer || '(empty)'}`);
  mkdirSync(dirname(SETTINGS_FILE), { recursive: true });
  writeFileSync(
    SETTINGS_FILE,
    JSON.stringify({ ...saved, ageIdentity: answer }, null, 2),
    { mode: 0o600 },
  );
  console.log(`Kept for next time (the path only): ${SETTINGS_FILE}`);
  return answer;
}

/** Asks what is missing, keeps the answers that are not secret, returns the access. */
export async function askProdAccess(env = process.env, options = {}) {
  const saved = readSettings();
  for (const key of staleSettings(saved))
    console.warn(
      `Ignored in ${SETTINGS_FILE}: "${key}" differs from the code (scripts/prod-access.mjs); remove it from the file`,
    );
  let access = prodAccess(env, saved, options);
  if (!access.missing.length) return access;
  if (!process.stdin.isTTY) {
    const names = access.missing.map(m => m.env ?? m.label).join(', ');
    throw new Error(`not in a terminal: set ${names}`);
  }
  console.log('Production access (Enter on a hidden field after pasting):');
  const answers = {};
  for (const m of access.missing) {
    if (m.secret) {
      answers[m.key] = await askHidden(m.label);
    } else {
      const rl = createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      const hint = m.fallback ? ` [${m.fallback}]` : '';
      answers[m.key] =
        (await rl.question(`${m.label}${hint}: `)).trim() || m.fallback || '';
      rl.close();
    }
  }
  const keep = rememberable(answers);
  if (Object.keys(keep).length) {
    mkdirSync(dirname(SETTINGS_FILE), { recursive: true });
    writeFileSync(
      SETTINGS_FILE,
      JSON.stringify({ ...saved, ...keep }, null, 2),
      { mode: 0o600 },
    );
    console.log(`Kept for next time (no password): ${SETTINGS_FILE}`);
  }
  const env2 = { ...env };
  for (const [key, value] of Object.entries(answers))
    if (QUESTIONS[key].env) env2[QUESTIONS[key].env] = value;
  access = prodAccess(env2, { ...saved, ...answers }, options);
  const left = access.missing.filter(m => m.key !== 'adminEmail');
  if (left.length)
    throw new Error(`missing: ${left.map(m => m.label).join(', ')}`);
  return access;
}
