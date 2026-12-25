// The containers of prod have the least rights they work with (S13.13). The text of the
// files is checked here; scripts/containers-smoke.sh runs the same files.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const url = path => new URL(`../${path}`, import.meta.url);
const read = path => readFileSync(url(path), 'utf8');

const app = read('docker-compose.yml');
const edge = read('infra/edge/docker-compose.yml');
const dockerfile = read('Dockerfile');
const deploy = read('.github/workflows/deploy-env.yml');
const PROXY_NETWORK = 'sfl-prod-proxy';
const PINNED = /@sha256:[0-9a-f]{64}$/;

test('the app has no rights it does not use', () => {
  assert.match(app, /^ {4}read_only: true$/m);
  assert.match(app, /^ {4}cap_drop: \[ALL\]$/m);
  assert.match(app, /^ {6}- no-new-privileges:true$/m);
  assert.match(app, /^ {10}pids: \d+$/m);
  assert.doesNotMatch(app, /cap_add/);
});

test('what the app writes is a volume or a small tmpfs', () => {
  for (const path of ['/tmp', '/app/server-nest/logs'])
    assert.match(app, new RegExp(`^ {6}- ${path}:.*size=\\d+m`, 'm'));
  assert.match(app, /- media:\/data\/media$/m);
  assert.match(app, /- backups:\/data\/backups$/m);
});

test('the proxy keeps only the right to listen on 80 and 443', () => {
  assert.match(edge, /^ {4}cap_drop: \[ALL\]$/m);
  assert.match(edge, /^ {4}cap_add: \[NET_BIND_SERVICE\]$/m);
  assert.match(edge, /^ {4}healthcheck:$/m);
});

test('only the proxy shares a network with the app', () => {
  const alias = PROXY_NETWORK.replace('prod', '${SFL_ENV:-prod}');
  assert.ok(app.includes(`name: ${alias}`));
  assert.doesNotMatch(app, /^ {2,6}edge:/m);
  assert.ok(edge.includes(`name: ${PROXY_NETWORK}`));
  // The network is external for both, so the deploy makes it before the proxy starts
  const made = deploy.indexOf('docker network create');
  assert.ok(made > 0 && made < deploy.indexOf('docker compose'));
});

test('the routes are checked with the new settings before the proxy is replaced', () => {
  const check = deploy.indexOf('docker compose run --rm');
  assert.ok(check > 0 && check < deploy.indexOf('docker compose up -d'));
});

test('the images are pinned, and Dependabot renews them', () => {
  const stages = [...dockerfile.matchAll(/^FROM (\S+) AS (\S+)$/gm)];
  const names = stages.map(([, , name]) => name);
  const outside = [...dockerfile.matchAll(/^FROM (\S+)/gm)]
    .map(([, image]) => image)
    .filter(image => !names.includes(image));
  assert.equal(outside.length, 1);
  assert.match(outside[0], PINNED);
  assert.match(edge.match(/^ {4}image: (\S+)$/m)[1], PINNED);

  assert.ok(existsSync(url('.github/dependabot.yml')));
  const updates = read('.github/dependabot.yml');
  for (const ecosystem of ['docker', 'docker-compose'])
    assert.match(updates, new RegExp(`package-ecosystem: ${ecosystem}$`, 'm'));
});
