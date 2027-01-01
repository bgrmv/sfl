// Headers of the edge proxy, deploy/caddy/sfl.caddy (S13.4).
// The text is always checked. With CADDY_BIN=<path to caddy> the file is also run in front
// of a small server that answers with the headers of Nest.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const read = path =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const FILE = fileURLToPath(
  new URL('../deploy/caddy/sfl.caddy', import.meta.url),
);
const site = read('deploy/caddy/sfl.caddy');

const policy = Object.fromEntries(
  (site.match(/Content-Security-Policy "([^"]+)"/)?.[1] ?? '')
    .split(';')
    .map(d => d.trim().split(/\s+/))
    .map(([name, ...sources]) => [name, sources]),
);

test('the policy blocks, it does not only report', () => {
  assert.doesNotMatch(site, /Content-Security-Policy-Report-Only "/);
  assert.ok(policy['default-src']);
});

test('scripts come only from the site itself', () => {
  assert.deepEqual(policy['script-src'], ["'self'"]);
  assert.deepEqual(policy['object-src'], ["'none'"]);
  assert.deepEqual(policy['frame-ancestors'], ["'none'"]);
});

test('the player of the album may open', () => {
  const viewer = read('client/src/entities/media/ui/media-viewer.component.ts');
  const [origin] = viewer.match(/https:\/\/www\.youtube[a-z-]*\.com/) ?? [];
  assert.ok(origin, 'the viewer has no address of YouTube');
  assert.ok(policy['frame-src'].includes(origin));
});

test('the photos of Google may load, other sites are not asked for a picture', () => {
  assert.ok(policy['img-src'].includes('https://*.googleusercontent.com'));
  assert.ok(!policy['img-src'].some(source => source.includes('gravatar')));
});

test('a video plays from the site, and from the page before it is sent (S15.25)', () => {
  assert.deepEqual(policy['media-src'], ["'self'", 'blob:']);
});

test('a hash of the build may have _ and -', () => {
  const pattern = new RegExp(site.match(/path_regexp hashed (\S+)/)[1]);
  for (const name of [
    '/main-MOWMLV53.js',
    '/chunk-BQPt_aUm.js',
    '/chunk-Cd-iRCVe.js',
  ]) {
    assert.match(name, pattern);
  }
  assert.doesNotMatch('/index.html', pattern);
});

const bin = process.env.CADDY_BIN;
test(
  'the answers through Caddy',
  { skip: !bin && 'CADDY_BIN is not set' },
  async t => {
    const nest = createServer((req, res) => {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      if (req.url.startsWith('/rest/avatars/'))
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      if (!req.url.startsWith('/rest'))
        res.setHeader('Cache-Control', 'public, max-age=0');
      res.end('ok');
    });
    let caddy;
    after(() => {
      caddy?.kill();
      nest.close();
    });
    await new Promise(done => nest.listen(0, '127.0.0.1', done));
    const config = `{\n\tadmin off\n\tauto_https off\n}\n${site.replace(
      'sfl-prod-app:3001',
      `127.0.0.1:${nest.address().port}`,
    )}`;
    caddy = spawn(bin, ['run', '--adapter', 'caddyfile', '--config', '-'], {
      env: { ...process.env, SFL_DOMAIN: 'http://127.0.0.1:18099' },
      stdio: ['pipe', 'ignore', 'pipe'],
    });
    let log = '';
    caddy.stderr.on('data', chunk => (log += chunk));
    caddy.stdin.end(config);

    const get = async path => {
      for (let i = 0; i < 50; i++) {
        try {
          return (await fetch(`http://127.0.0.1:18099${path}`)).headers;
        } catch {
          await new Promise(done => setTimeout(done, 100));
        }
      }
      throw new Error(`Caddy does not answer: ${log}`);
    };
    const cache = async path => (await get(path)).get('cache-control');

    await t.test('one value of each header, the one of the proxy', async () => {
      const headers = await get('/');
      assert.equal(headers.get('x-frame-options'), 'DENY');
      assert.equal(headers.get('x-content-type-options'), 'nosniff');
      assert.equal(
        headers.get('referrer-policy'),
        'strict-origin-when-cross-origin',
      );
      assert.match(headers.get('permissions-policy'), /camera=\(\)/);
      assert.match(
        headers.get('content-security-policy'),
        /default-src 'self'/,
      );
      assert.equal(headers.get('content-security-policy-report-only'), null);
    });
    await t.test('caches', async () => {
      const forever = 'public, max-age=31536000, immutable';
      assert.equal(await cache('/'), 'no-cache');
      assert.equal(await cache('/players/1'), 'no-cache');
      assert.equal(await cache('/chunk-BQPt_aUm.js'), forever);
      assert.equal(await cache('/rest/version'), 'no-store');
      assert.equal(await cache('/rest/avatars/x'), forever);
    });
  },
);
