import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkOverride, lockfileVersions, manifestWithoutOverrides, parseSelector, satisfies } from './overrides-report.mjs';

test('ranges used by overrides', () => {
  assert.ok(satisfies('1.20.3', '<1.20.9'));
  assert.ok(!satisfies('1.20.9', '<1.20.9'));
  assert.ok(satisfies('0.5.0', '>=0.2.0 <1.0.0'));
  assert.ok(!satisfies('1.0.0', '>=0.2.0 <1.0.0'));
  assert.ok(satisfies('1.20.12', '^1.20.9'));
  assert.ok(!satisfies('2.0.0', '^1.20.9'));
  assert.ok(satisfies('0.1.13', '^0.1.13') && !satisfies('0.2.0', '^0.1.13'));
  assert.ok(satisfies('3.0.4', '^3 || ^4') && satisfies('4.0.7', '^3 || ^4') && !satisfies('2.3.2', '^3 || ^4'));
  assert.ok(satisfies('1.2.9', '~1.2.3') && !satisfies('1.3.0', '~1.2.3'));
  assert.ok(satisfies('5.0.0', '*') && satisfies('1.9.9', '1.x') && !satisfies('2.0.0', '1.x'));
  assert.ok(satisfies('4.21.0', '>= 4.21.0'));
  assert.ok(!satisfies('2.0.0-rc.1', '>=2.0.0'));
});

test('selectors', () => {
  assert.deepEqual(parseSelector('multer'), { name: 'multer', range: '*' });
  assert.deepEqual(parseSelector('path-to-regexp@>=0.2.0 <1.0.0'), { name: 'path-to-regexp', range: '>=0.2.0 <1.0.0' });
  assert.deepEqual(parseSelector('@scope/pkg@<2'), { name: '@scope/pkg', range: '<2' });
  assert.equal(parseSelector('express>body-parser').unsupported, true);
});

const LOCK = `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      body-parser:
        specifier: ^1.20.0
        version: 1.20.3

packages:

  body-parser@1.20.3:
    resolution: {integrity: sha512-x}

  '@scope/pkg@1.0.0':
    resolution: {integrity: sha512-y}

  minimatch@3.1.2:
    resolution: {integrity: sha512-z}

  minimatch@9.0.9:
    resolution: {integrity: sha512-w}

snapshots:

  body-parser@1.20.3(supports-color@8.1.1):
    dependencies: {}
`;

test('versions from a lockfile, only its packages section', () => {
  const v = lockfileVersions(LOCK);
  assert.deepEqual([...v.get('body-parser')], ['1.20.3']);
  assert.deepEqual([...v.get('@scope/pkg')], ['1.0.0']);
  assert.deepEqual([...v.get('minimatch')], ['3.1.2', '9.0.9']);
});

test('an override is needed only when the tree without it holds a version it fixes', () => {
  const v = lockfileVersions(LOCK);
  assert.equal(checkOverride('body-parser@<1.20.9', '^1.20.9', v).status, 'needed');
  assert.equal(checkOverride('minimatch@<3.1.4', '^3.1.4', v).status, 'needed');
  assert.equal(checkOverride('minimatch@>=9.0.0 <9.0.7', '^9.0.7', v).status, 'unused');
  assert.equal(checkOverride('lodash@<4.18.0', '^4.18.0', v).status, 'unused');
  assert.equal(checkOverride('body-parser', '^1.20.0', v).status, 'unused');
  assert.equal(checkOverride('body-parser', '^2.0.0', v).status, 'needed');
  assert.equal(checkOverride('express>body-parser', '^1.20.9', v).status, 'unknown');
});

test('the manifest for resolution drops overrides, workspace links and scripts', () => {
  const m = manifestWithoutOverrides({
    name: 'x',
    scripts: { prepare: 'husky' },
    dependencies: { '@sfl/domain': 'workspace:*', express: '^5.0.0' },
    pnpm: { overrides: { a: '1' } },
  });
  assert.deepEqual(m, { name: 'x', dependencies: { express: '^5.0.0' }, pnpm: {} });
});
