// Run by `pnpm check` (step client:fonts) with `node --test`.
// A font face without `unicode-range` is loaded by every page, whatever its text: that is how
// the site took 292 kB of fonts instead of 108 (S12.3).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  FONT_WEIGHTS,
  LATVIAN,
  latvianFile,
  latvianSubset,
} from './latvian-fonts.mjs';
import { codePointsOf } from './woff2-letters.mjs';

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
    for (const [font, list] of Object.entries(FONT_WEIGHTS))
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

const ALPHABETS = {
  English: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
  Russian: 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя',
  Latvian: LATVIAN,
  'the quotes and dashes': '«»„“”‘’–—…№€',
};
const FACES = Object.entries(FONT_WEIGHTS).flatMap(([font, weights]) =>
  weights.map(weight => [font, weight]),
);
const letters = file => codePointsOf(readFileSync(file));
const code = text => [...text].map(letter => letter.codePointAt(0));

describe('the letters of the three languages (S10.200)', () => {
  for (const [font, weight] of FACES)
    it(`${font} ${weight} draws all of them`, () => {
      const drawn = new Set(
        ['latin', 'latin-ext', 'cyrillic'].flatMap(subset => [
          ...letters(
            at(
              `../node_modules/@fontsource/${font}/files/${font}-${subset}-${weight}-normal.woff2`,
            ),
          ),
        ]),
      );
      for (const [alphabet, text] of Object.entries(ALPHABETS)) {
        const missing = [...text].filter(x => !drawn.has(x.codePointAt(0)));
        assert.equal(missing.join(''), '', alphabet);
      }
    });

  for (const [font, weight] of FACES)
    it(`${font} ${weight}: the small Latvian file is cut from the package`, async () => {
      const kept = readFileSync(latvianFile(font, weight));
      assert.deepEqual(
        [...codePointsOf(kept)].sort((a, b) => a - b),
        code(LATVIAN).sort((a, b) => a - b),
      );
      assert.ok(
        kept.equals(await latvianSubset(font, weight)),
        'the package has changed: run `node scripts/latvian-fonts.mjs` in client/',
      );
    });

  it('the browser takes the small file for exactly the Latvian letters', () => {
    const range = /'latvian': unquote\(\s*'([^']+)'/.exec(scss)?.[1] ?? '';
    const covered = range.split(',').flatMap(part => {
      const [from, to = from] = part
        .trim()
        .replace('U+', '')
        .split('-')
        .map(x => parseInt(x, 16));
      return Array.from({ length: to - from + 1 }, (_, i) => from + i);
    });
    assert.deepEqual(
      covered,
      code(LATVIAN).sort((a, b) => a - b),
    );
  });

  it('the small file comes after latin-ext: of two ranges the later one wins', () => {
    assert.ok(scss.indexOf("'latvian':") > scss.indexOf("'latin-ext':"));
  });
});
