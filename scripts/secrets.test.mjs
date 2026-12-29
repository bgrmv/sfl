// The secret scanner really fails on a secret, and CI runs it (S8.3).
// Needs gitleaks, like the secrets:* steps of check.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const configs = {
  dir: join(root, '.gitleaks.toml'),
  git: join(root, '.gitleaks.history.toml'),
};
// Made up and glued together here, so that the scan of this repository does not find it
const fake = ['ghp', 'x7Kq2mVb9TzR4wLc8NfY1sHd6GjP3aUe5BoQ'].join('_');

const run = (cmd, args, cwd) => spawnSync(cmd, args, { cwd, encoding: 'utf8' });
const scan = (mode, cwd) => {
  const r = run(
    'gitleaks',
    [mode, '.', '--no-banner', '--redact', '--verbose', '-c', configs[mode]],
    cwd,
  );
  assert.ifError(r.error);
  return { status: r.status, output: r.stdout + r.stderr };
};

describe('gitleaks with the configs of the repository', () => {
  let dir;
  const git = (...args) => {
    const r = run(
      'git',
      ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args],
      dir,
    );
    assert.equal(r.status, 0, r.stderr);
  };
  const commit = text => {
    writeFileSync(join(dir, 'app.ts'), text);
    git('add', '.');
    git('-c', 'commit.gpgsign=false', 'commit', '-qm', 'test');
  };

  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'sfl-secrets-'));
    git('init', '-q', '-b', 'main');
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  it('passes when there is no secret', () => {
    commit('export const a = 1;\n');
    assert.equal(scan('dir', dir).status, 0);
    assert.equal(scan('git', dir).status, 0);
  });

  it('fails on a secret in the tree and does not print it', () => {
    commit(`export const token = '${fake}';\n`);
    const { status, output } = scan('dir', dir);
    assert.equal(status, 1);
    assert.match(output, /REDACTED/);
    assert.ok(!output.includes(fake));
  });

  it('fails on a secret that a later commit removed', () => {
    commit('export const a = 1;\n');
    assert.equal(scan('dir', dir).status, 0);
    const { status, output } = scan('git', dir);
    assert.equal(status, 1);
    assert.ok(!output.includes(fake));
  });

  it('excuses no file in the history by its path alone (S13.12)', () => {
    git('checkout', '-q', '--orphan', 'paths');
    git('rm', '-rqf', '.');
    git('branch', '-D', '-q', 'main');
    commit('export const a = 1;\n');
    assert.equal(scan('git', dir).status, 0);
    for (const folder of ['server-nest', 'ssl', '_backups', 'dist'])
      mkdirSync(join(dir, folder));
    const paths = [
      'server-nest/.env',
      'server-nest/README.md',
      'ssl/localhost.key',
      '_backups/test.users.json',
      'dist/main.js',
    ];
    for (const path of paths)
      writeFileSync(join(dir, path), `token = '${fake}'\n`);
    git('add', '-f', '.');
    git('-c', 'commit.gpgsign=false', 'commit', '-qm', 'paths');
    assert.equal(scan('dir', dir).status, 0);
    const { status, output } = scan('git', dir);
    assert.equal(status, 1);
    for (const path of paths) assert.ok(output.includes(path), path);
  });
});

describe('ci.yml', () => {
  const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
  const check = ci.slice(ci.indexOf('  check:'), ci.indexOf('  image:'));

  it('runs every step of pnpm check', () => {
    assert.match(check, /run: pnpm check$/m);
  });

  it('installs gitleaks and fetches the whole history', () => {
    assert.match(check, /install-gitleaks\.sh/);
    assert.match(check, /fetch-depth: 0$/m);
  });
});
