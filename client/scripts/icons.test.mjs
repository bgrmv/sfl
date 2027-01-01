// The icons and the manifest of the site (S10.239): node --test scripts/icons.test.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { icons } from './icons.mjs';

const at = path => new URL(`../src/${path}`, import.meta.url);
const read = path => readFileSync(at(path), 'utf8');
const manifest = JSON.parse(read('manifest.webmanifest'));
const index = read('index.html');

/** Width and height from the head of a PNG. */
const sizeOf = data => [data.readUInt32BE(16), data.readUInt32BE(20)];

test('the text files of the icons are those of the script', async () => {
  const drawn = await icons();
  assert.equal(
    read('assets/icons/icon.svg'),
    drawn['assets/icons/icon.svg'].toString(),
    'run node scripts/icons.mjs',
  );
  for (const path of Object.keys(drawn)) assert.ok(existsSync(at(path)), path);
});

test('favicon.ico holds 16, 32 and 48', () => {
  const data = readFileSync(at('favicon.ico'));
  assert.deepEqual([...data.subarray(0, 4)], [0, 0, 1, 0]);
  const sizes = Array.from({ length: data.readUInt16LE(4) }, (_, i) => {
    const offset = data.readUInt32LE(6 + 16 * i + 12);
    return sizeOf(data.subarray(offset));
  });
  assert.deepEqual(sizes, [
    [16, 16],
    [32, 32],
    [48, 48],
  ]);
});

test('the manifest names real icons of their real size', () => {
  for (const icon of manifest.icons) {
    const data = readFileSync(at(icon.src.replace(/^\//, '')));
    if (icon.type === 'image/png')
      assert.deepEqual(sizeOf(data).join('x'), icon.sizes, icon.src);
  }
  const has = (sizes, purpose) =>
    manifest.icons.some(
      i => i.sizes === sizes && (i.purpose ?? 'any') === purpose,
    );
  for (const purpose of ['any', 'maskable'])
    for (const sizes of ['192x192', '512x512'])
      assert.ok(has(sizes, purpose), `${sizes} ${purpose}`);
});

test('the icon of an iPhone is 180 and not transparent', () => {
  const data = readFileSync(at('assets/icons/apple-touch-icon.png'));
  assert.deepEqual(sizeOf(data), [180, 180]);
  assert.equal(data[25], 2, 'colour without transparency');
  assert.match(index, /rel="apple-touch-icon"/);
});

test('the page links only files that exist', () => {
  const links = [...index.matchAll(/<link\b[^>]*\bhref="([^"]+)"/g)];
  assert.ok(links.length >= 4);
  for (const [, href] of links) assert.ok(existsSync(at(href)), href);
});

// The full name may change (S10.239): the manifest and the title of Home change together
test('the full name is the one of the home page', () => {
  const pages = readFileSync(
    new URL(
      '../../server-nest/src/entities/previews/site-pages.ts',
      import.meta.url,
    ),
    'utf8',
  );
  assert.equal(manifest.name, pages.match(/title: '([^']+)'/)[1]);
  assert.equal(manifest.short_name, 'SFL');
});
