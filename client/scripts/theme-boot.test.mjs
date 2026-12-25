// Run by `pnpm check` (step client:theme-boot) with `node --test`.
// src/assets/theme-boot.js sets the theme before the first paint, so a light page does not blink
// dark (S10.50). It is a file, not an inline script: the CSP of the site is script-src 'self'.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import vm from 'node:vm';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const boot = read('../src/assets/theme-boot.js');

/** What the page wears after the script, for a stored choice and a device. */
function open(choice, { light = false, blocked = false } = {}) {
  const dataset = {};
  vm.runInNewContext(boot, {
    document: { documentElement: { dataset } },
    localStorage: {
      getItem: key => {
        if (blocked) throw new Error('blocked');
        return key === 'sfl.theme' ? choice : null;
      },
    },
    matchMedia: () => ({ matches: light }),
  });
  return dataset.theme;
}

describe('theme before the first paint', () => {
  it('nothing chosen: dark, on a light device too', () => {
    assert.equal(open(null, { light: true }), 'dark');
    assert.equal(open('blue', { light: true }), 'dark');
  });
  it('light and dark are what was chosen', () => {
    assert.equal(open('light'), 'light');
    assert.equal(open('dark', { light: true }), 'dark');
  });
  it('auto asks the device', () => {
    assert.equal(open('auto', { light: true }), 'light');
    assert.equal(open('auto'), 'dark');
  });
  it('a blocked storage does not break the page', () => {
    assert.equal(open('light', { blocked: true }), 'dark');
  });
  it('index.html loads it as a file, before the application', () => {
    assert.match(
      read('../src/index.html'),
      /<head>[\s\S]*<script src="assets\/theme-boot\.js"><\/script>[\s\S]*<\/head>/,
    );
  });
  it('the key is the one of ThemeStore', () => {
    assert.match(
      read('../src/shared/store/theme.store.ts'),
      /THEME_KEY = 'sfl\.theme'/,
    );
  });
});
