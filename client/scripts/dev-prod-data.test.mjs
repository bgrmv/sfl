// Run by `pnpm check` (step client:prod-proxy) with `node --test`.
// `pnpm dev:client:prod-data` starts from any shell, Windows included (S11.14):
// no `VAR=value command` and no `rm -rf` in the scripts, the work is done in Node.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { plan } from './dev-prod-data.mjs';

const ADDRESS = 'https://prod.example';
const withCertificate = { hasCertificate: true };

describe('plan', () => {
  it('takes the address from PROD_URL', () => {
    const { env } = plan([], { PROD_URL: ADDRESS }, withCertificate);
    assert.equal(env.PROD_URL, ADDRESS);
  });

  it('takes the address as an argument, which wins over PROD_URL', () => {
    const { env } = plan(
      [ADDRESS],
      { PROD_URL: 'https://old.example' },
      withCertificate,
    );
    assert.equal(env.PROD_URL, ADDRESS);
  });

  it('stops before the build when the address is missing or not https', () => {
    assert.throws(() => plan([], {}, withCertificate), /PROD_URL/);
    assert.throws(
      () => plan(['http://prod.example'], {}, withCertificate),
      /https/,
    );
    assert.throws(
      () => plan(['prod.example'], {}, withCertificate),
      /PROD_URL.*https:\/\//,
    );
  });

  it('builds the client for its own origin, whatever the shell has set', () => {
    const { env } = plan(
      [ADDRESS],
      { API_URL: 'https://sfl.com:3001/rest', APP_ENV: 'production' },
      withCertificate,
    );
    assert.equal(env.API_URL, '/rest');
    assert.equal(env.APP_ENV, 'local');
  });

  it('serves the read-only configuration', () => {
    const { serve } = plan([ADDRESS], {}, withCertificate);
    assert.deepEqual(serve, ['serve', '--configuration', 'prod-data']);
  });

  it('without ssl/ lets the dev server make its own certificate', () => {
    const { serve } = plan([ADDRESS], {}, { hasCertificate: false });
    assert.deepEqual(serve.slice(3), ['--ssl-key=', '--ssl-cert=']);
  });
});

describe('package scripts', () => {
  it('use no syntax that only a POSIX shell understands', () => {
    for (const [file, name] of [
      ['../../package.json', 'dev:client:prod-data'],
      ['../package.json', 'dev:prod-data'],
    ]) {
      const { scripts } = JSON.parse(
        readFileSync(new URL(file, import.meta.url), 'utf8'),
      );
      assert.match(scripts[name], /^node \S+$/, `${file} ${name}`);
      assert.equal(scripts[`pre${name}`], undefined);
    }
  });

  it('read files by a path that is valid on Windows', () => {
    const source = readFileSync(
      new URL('set-env.mjs', import.meta.url),
      'utf8',
    );
    // `/C:/…`: the pathname of a file URL is not a path there
    assert.doesNotMatch(source, /import\.meta\.url\)\.pathname/);
  });
});
