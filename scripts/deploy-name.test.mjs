// The names of the deploys in the list on GitHub (S10.172). Run: node --test scripts/deploy-name.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { deployName } from './deploy-name.mjs';

function repo(version, notes) {
  const root = mkdtempSync(join(tmpdir(), 'deploy-name-'));
  mkdirSync(join(root, 'docs/releases'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version }));
  if (notes) writeFileSync(join(root, `docs/releases/${version}.md`), notes);
  return root;
}
const workflow = name =>
  readFileSync(
    new URL(`../.github/workflows/${name}.yml`, import.meta.url),
    'utf8',
  );

test('the name takes the version and the title of the release', () => {
  const notes =
    '---\nversion: 1.107.0\ndate: 2026-12-25\ntitle: One name: S26/27\n---\n\n- **New** title: no\n';
  assert.deepEqual(deployName(repo('1.107.0', notes)), {
    version: '1.107.0',
    title: 'One name: S26/27',
  });
});

test('without the notes or a title the version is enough', () => {
  assert.deepEqual(deployName(repo('2.0.0')), { version: '2.0.0', title: '' });
  assert.deepEqual(deployName(repo('2.0.0', '---\ntitle:\ndate: x\n---\n')), {
    version: '2.0.0',
    title: '',
  });
});

test('the title of a deploy starts with the version', () => {
  assert.match(
    workflow('deploy'),
    /^run-name:[^#]*format\('Deploy \{0\}: \{1\}', inputs\.version, inputs\.title\)/m,
  );
});

// main may move between the merge and the start of the deploy
test('the check, the image and the deploy take the commit of the release', () => {
  const deploy = workflow('deploy');
  assert.equal(deploy.match(/ref: \$\{\{ inputs\.commit \}\}/g).length, 3);
  assert.doesNotMatch(deploy, /github\.sha/);
});
