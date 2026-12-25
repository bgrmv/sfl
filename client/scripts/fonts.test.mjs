// Run by `pnpm check` (step client:fonts) with `node --test`.
// A font face without `unicode-range` is loaded by every page, whatever its text: that is how
// the site took 292 kB of fonts instead of 108 (S12.3).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const at = path => new URL(path, import.meta.url);
const read = path => readFileSync(at(path), 'utf8');
const plain = text => text.replace(/\s+/g, '');

const styles = JSON.parse(read('../angular.json')).projects['sfl-client']
  .architect.build.options.styles;
const scss = read('../src/assets/styles/fonts.scss');

describe('the fonts of the site', () => {
  it('no style of the build takes the text fonts without their ranges', () => {
    assert.ok(styles.includes('src/assets/styles/fonts.scss'));
    assert.deepEqual(
      styles.filter(s => /^@fontsource\/(?!material-icons\/)/.test(s)),
      [],
    );
  });

  for (const font of ['inter', 'oswald']) {
    // The newest symbols of Inter only, no text uses them
    const known = text => text.replace('U+20AD-20C4', 'U+20AD-20C0');

    it(`${font}: the ranges are those of the package`, () => {
      const ranges = JSON.parse(
        read(`../node_modules/@fontsource/${font}/unicode.json`),
      );
      for (const subset of ['latin', 'latin-ext', 'cyrillic'])
        assert.ok(
          known(plain(scss)).includes(known(`'${ranges[subset]}'`)),
          subset,
        );
    });
  }

  it('every weight has its files in the package', () => {
    const weights = { inter: [400, 500, 600, 700], oswald: [500, 600, 700] };
    for (const [font, list] of Object.entries(weights))
      for (const weight of list)
        for (const subset of ['latin', 'latin-ext', 'cyrillic'])
          assert.ok(
            existsSync(
              at(
                `../node_modules/@fontsource/${font}/files/${font}-${subset}-${weight}-normal.woff2`,
              ),
            ),
          );
  });
});
