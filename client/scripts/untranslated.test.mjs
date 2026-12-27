import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { report, TRANSLATED, untranslated } from './untranslated.mjs';

const component = template =>
  `@Component({ selector: 'sfl-x', template: \`${template}\` }) class X {}`;

test('a translated part of the site has no English texts of its own (S10.204)', () => {
  const found = report(join(import.meta.dirname, '..'), TRANSLATED);
  assert.deepEqual(
    found,
    [],
    'Put the text into the dictionary of the page (defineTexts, docs/development.md)',
  );
});

test('finds the texts of a template, its spoken attributes and expressions', () => {
  assert.deepEqual(
    untranslated(
      component(
        '<p title="Last game" class="big card">Open {{ a }}</p>{{ b || "No goals" }}',
      ),
    ),
    ['title: Last game', 'text: Open', 'expression: No goals'],
  );
});

test('finds the strings of the code, not the keys, the imports and the errors', () => {
  assert.deepEqual(
    untranslated(
      [
        "import { a } from './Some file';",
        "const label = 'Clean sheet';",
        'const n = `Game ${a}`;',
        "const key = 'yellow'; const css = 'k-muted';",
        "throw new Error('No such game');",
      ].join('\n'),
    ),
    ['string: Clean sheet', 'string: Game'],
  );
});

test('names of the league and a marked line are the same in every language', () => {
  assert.deepEqual(untranslated(component('<b>MVP</b> SFL S26/27')), []);
  assert.deepEqual(
    untranslated("const day = 'Saturday'; // i18n-same: a key"),
    [],
  );
});

test('a value that is only compared is not a text (S10.211)', () => {
  assert.deepEqual(
    untranslated(
      [
        "switch (e.key) { case 'Enter': break; }",
        "if (key !== 'Home' && !['End'].includes(key)) go();",
        'const columns = `8px repeat(${n}, minmax(52px, auto)) 8px`;',
        "const word = ok ? 'Open' : '';",
      ].join('\n'),
    ),
    ['string: Open'],
  );
});
