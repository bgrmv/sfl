// Run by `pnpm check` (step client:storage) with `node --test`.
// Whatever the site keeps in the browser is on the list that the visitor reads (S8.16).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  checkSources,
  compare,
  policyHosts,
  readCode,
  readDocs,
  readRecord,
} from './browser-storage.mjs';

const code = text => readCode({ 'a.ts': text });

describe('what the code keeps in the browser', () => {
  it('finds a key written as a string, as a constant and as an imported constant', () => {
    const { items, problems } = readCode({
      'keys.ts': `export const THEME = 'sfl.theme';`,
      'a.ts': `import { THEME } from './keys';
        const NOTE = 'sfl.note' as const;
        localStorage.setItem(THEME, 'x');
        window.sessionStorage.getItem(NOTE);
        localStorage.removeItem(\`old\`);`,
    });
    assert.deepEqual(problems, []);
    assert.deepEqual(
      items.map(i => [i.place, i.key, i.erases]),
      [
        ['localStorage', 'sfl.theme', false],
        ['sessionStorage', 'sfl.note', false],
        ['localStorage', 'old', true],
      ],
    );
  });

  it('follows a renamed import between the files of a build', () => {
    const { items, problems } = readCode({
      'chunk-A.js': 'var e=`sfl.x`,t=`other`;export{e as t,t as n};',
      'chunk-B.js':
        'import{t as r}from"./chunk-A.js";localStorage.setItem(r,`1`)',
    });
    assert.deepEqual(problems, []);
    assert.equal(items[0].key, 'sfl.x');
  });

  it('finds the cookies of the server', () => {
    const { items } = code(
      `const C = 'state'; res.cookie(C, 1, {}); res.clearCookie('old', {});`,
    );
    assert.deepEqual(
      items.map(i => [i.place, i.key, i.erases]),
      [
        ['cookie', 'state', false],
        ['cookie', 'old', true],
      ],
    );
  });

  for (const [what, text] of Object.entries({
    'a computed key': 'localStorage.setItem(`sfl.${id}`, 1)',
    'an unknown constant': 'localStorage.setItem(KEY, 1)',
    'a key as a property': 'localStorage.theme = 1',
    'the storage under another name': 'const s = window.localStorage;',
    'the storage by a string': `window['sessionStorage'].setItem('a', 1)`,
    'a cookie set by the page': `document.cookie = 'a=1'`,
    IndexedDB: `indexedDB.open('a')`,
    'the cache of a service worker': `caches.open('a')`,
    'a service worker': `navigator.serviceWorker.register('a')`,
  }))
    it(`refuses ${what}: the key cannot be checked`, () => {
      assert.equal(code(text).problems.length, 1);
    });

  it('text and comments are not code', () => {
    const found = code(`// localStorage.setItem('a', 1)
      const text = 'localStorage and https://';
      const names = { localStorage: 'memory of the browser' };`);
    assert.deepEqual(found.items, []);
    assert.deepEqual(found.problems, []);
  });
});

describe('the addresses of other sites', () => {
  it('finds them in strings and templates, not in comments', () => {
    const { hosts } = code(`// https://comment.example
      const SITE = 'links.example';
      const a = ['https://a.example/x', \`https://b.example/\${id}?c\`, \`https://\${SITE}\`];`);
    assert.deepEqual([...hosts].sort(), [
      'a.example',
      'b.example',
      'links.example',
    ]);
  });

  it('refuses an address whose site is known only when the page runs', () => {
    assert.equal(code('const a = `https://${host}/x`').problems.length, 1);
  });
});

describe('the list and the code', () => {
  const record = {
    items: [{ key: 'a', place: 'localStorage' }],
    erased: ['old'],
  };
  const docs = {
    items: [{ key: 'a', place: 'localStorage' }],
    hosts: ['*.pictures.example'],
  };
  const item = (key, place = 'localStorage', erases = false) => ({
    key,
    place,
    erases,
    file: 'a.ts',
  });

  it('agree', () => {
    assert.deepEqual(
      compare(record, docs, {
        items: [item('a'), item('old', 'localStorage', true)],
        hosts: ['x.pictures.example', '*.pictures.example'],
      }),
      [],
    );
  });
  it('a new key, a key in another place and an old key written again fail', () => {
    for (const added of [item('b'), item('a', 'sessionStorage'), item('old')]) {
      const problems = compare(record, docs, {
        items: [item('a'), added],
        hosts: [],
      });
      assert.equal(problems.length, 1, JSON.stringify(added));
      assert.match(problems[0], new RegExp(added.key));
    }
  });
  it('a record that nobody writes any more fails', () => {
    assert.match(compare(record, docs, { items: [], hosts: [] })[0], /«a»/);
  });
  it('a new site fails, a look-alike too', () => {
    for (const host of ['new.example', 'pictures.example.evil'])
      assert.match(
        compare(record, docs, { items: [item('a')], hosts: [host] })[0],
        new RegExp(host),
      );
  });
  it('the page and docs/cookies.md must name the same', () => {
    assert.equal(
      compare(record, { ...docs, items: [] }, { items: [item('a')], hosts: [] })
        .length,
      1,
    );
  });
});

describe('the site', () => {
  it('keeps nothing that is not on the list', () => {
    assert.deepEqual(checkSources(), []);
  });
  it('the list and the policy of the edge proxy are read', () => {
    assert.ok(readRecord().items.length > 5);
    assert.ok(readDocs().hosts.length > 5);
    assert.ok(policyHosts().length > 2);
  });
});
