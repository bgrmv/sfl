// Run by `pnpm check` (step client:contrast) with `node --test`.
// WCAG 2.2 AA of the pairs "text on background" of both themes (S10.12, S10.50): the
// tokens are read from tokens.scss, so a changed colour that breaks a pair fails here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const source = readFileSync(
  resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../src/assets/styles/tokens.scss',
  ),
  'utf8',
);
/** The `--sfl-*` colours of the block that opens with `selector`. */
const colours = selector => {
  const start = source.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `${selector} is not in tokens.scss`);
  const block = source.slice(start, source.indexOf('\n}', start));
  return Object.fromEntries(
    [...block.matchAll(/--sfl-([\w-]+):\s*#([0-9a-fA-F]{3,6});/g)].map(
      ([, name, hex]) => [
        name,
        hex.length === 3 ? hex.replace(/./g, '$&$&') : hex,
      ],
    ),
  );
};
const dark = colours("[data-theme='dark']");
const light = colours(":root[data-theme='light']");
const THEMES = { dark, light: { ...dark, ...light } };

const luminance = hex => {
  const [r, g, b] = [0, 2, 4]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (theme, a, b) => {
  const [light, darker] = [a, b]
    .map(name => {
      assert.ok(theme[name], `token --sfl-${name} is not in the theme`);
      return luminance(theme[name]);
    })
    .sort((x, y) => y - x);
  return (light + 0.05) / (darker + 0.05);
};

describe('contrast of the themes (WCAG 2.2 AA)', () => {
  // [text, background, minimum]: 4.5 for text, 3 for large text and borders of controls
  const pairs = [
    ['text', 'bg', 4.5],
    ['text', 'surface', 4.5],
    ['text', 'surface-2', 4.5],
    ['muted', 'bg', 4.5],
    ['muted', 'surface', 4.5],
    ['muted', 'surface-2', 4.5],
    ['accent', 'bg', 4.5],
    ['accent', 'surface', 4.5],
    ['accent', 'surface-2', 4.5],
    ['on-fill', 'fill', 4.5],
    ['link', 'bg', 4.5],
    ['link', 'surface', 4.5],
    // The line under a link and a visited link (S10.245)
    ['link-visited', 'bg', 4.5],
    ['link-visited', 'surface', 4.5],
    ['link-line', 'bg', 3],
    ['link-line', 'surface', 3],
    ['link-visited-line', 'bg', 3],
    ['link-visited-line', 'surface', 3],
    ['on-accent', 'accent', 4.5],
    ['neg', 'bg', 4.5],
    ['neg', 'surface', 4.5],
    ['on-neg', 'neg', 4.5],
    // Green of a list done: a border, and text on the page
    ['pos', 'bg', 4.5],
    ['pos', 'surface-2', 3],
    // The colours of the teams: the red shirt as text and the white one under its label
    ['team-red', 'bg', 4.5],
    ['team-red', 'surface', 4.5],
    ['team-red', 'surface-2', 4.5],
    ['team-yellow', 'bg', 4.5],
    ['team-yellow', 'surface', 4.5],
    ['team-yellow', 'surface-2', 4.5],
    ['on-team-yellow', 'team-yellow', 4.5],
    ['on-team-red', 'team-red', 4.5],
    ['on-side-sea', 'side-sea', 4.5],
    ['on-side-dune', 'side-dune', 4.5],
    ['on-side-center', 'side-center', 4.5],
    // The line-up map: the names over the sea, the sand and the dunes
    ['text', 'sea', 4.5],
    ['muted', 'sea', 4.5],
    ['text', 'dune', 4.5],
    ['muted', 'dune', 4.5],
    ['note', 'surface', 4.5],
    ['note', 'surface-2', 4.5],
    ['on-note', 'note', 4.5],
    ['gold', 'surface', 3],
    ['silver', 'surface', 3],
    ['bronze', 'surface', 3],
    ['draw', 'surface', 3],
    ['on-medal', 'draw', 4.5],
    ['on-medal', 'gold', 4.5],
    ['on-medal', 'silver', 4.5],
    ['on-medal', 'bronze', 4.5],
  ];

  for (const [name, theme] of Object.entries(THEMES)) {
    for (const [fg, bg, minimum] of pairs) {
      it(`${name}: ${fg} on ${bg} is at least ${minimum}:1`, () => {
        const got = ratio(theme, fg, bg);
        assert.ok(got >= minimum, `${fg} on ${bg}: ${got.toFixed(2)}`);
      });
    }
  }

  it('the board of the score is dark in both themes: it wears data-theme="dark"', () => {
    for (const fg of ['text', 'muted', 'accent', 'team-yellow', 'team-red'])
      assert.ok(ratio(dark, fg, 'score-bg') >= 4.5, fg);
  });

  it('the light theme changes every colour of the dark one or keeps it on purpose', () => {
    const same = Object.keys(dark).filter(name => !(name in light));
    // The board and the yellow of a filled button are the same in both
    assert.deepEqual(same.sort(), ['fill', 'on-fill', 'score-bg']);
  });

  for (const [name, theme] of Object.entries(THEMES))
    it(`${name}: the red of the team is red, not pink (S10.181)`, () => {
      const [r, g, b] = [0, 2, 4].map(i =>
        parseInt(theme['team-red'].slice(i, i + 2), 16),
      );
      assert.ok(r > 190 && g < 60 && b < 60, `${r} ${g} ${b}`);
    });

  it('computes the ratio like the references: black on white is 21:1', () => {
    const black = luminance('000000');
    const white = luminance('ffffff');
    assert.ok(Math.abs((white + 0.05) / (black + 0.05) - 21) < 1e-5);
  });
});
