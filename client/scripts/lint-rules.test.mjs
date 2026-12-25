// The lint keeps data of people out of HTML (S8.6): a template and a script each have their own rule.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const cwd = join(dirname(fileURLToPath(import.meta.url)), '..');
const eslint = new ESLint({ cwd });

const refused = async (code, file) => {
  const [result] = await eslint.lintText(code, {
    filePath: join(cwd, 'src/pages/sample', file),
  });
  return result.messages.some(m => m.ruleId === 'no-restricted-syntax');
};
const component = template =>
  `import { Component } from '@angular/core';
@Component({ selector: 'sfl-sample', template: \`${template}\` })
export class SampleComponent {}
`;

for (const attribute of ['innerHTML', 'innerHtml', 'outerHTML', 'srcdoc']) {
  test(`a template does not bind ${attribute}`, async () => {
    const html = `<p [${attribute}]="name()"></p>`;
    assert.equal(await refused(html, 'sample.component.html'), true);
    assert.equal(await refused(component(html), 'sample.component.ts'), true);
  });
}

for (const line of [
  'el.innerHTML = name;',
  'el.outerHTML = name;',
  "el.insertAdjacentHTML('beforeend', name);",
  'sanitizer.bypassSecurityTrustHtml(name);',
  'sanitizer.bypassSecurityTrustUrl(name);',
]) {
  test(`a script does not say ${line}`, async () => {
    const code = `export const show = (el: any, sanitizer: any, name: string) => { ${line} };\n`;
    assert.equal(await refused(code, 'sample.ts'), true);
  });
}

test('text, links and pictures by a binding stay allowed', async () => {
  const html =
    '<a [href]="link()">{{ name() }}</a><img [src]="src()" alt="" />';
  assert.equal(await refused(html, 'sample.component.html'), false);
  assert.equal(await refused(component(html), 'sample.component.ts'), false);
  assert.equal(
    await refused(
      'export const read = (el: any) => el.innerHTML;\n',
      'sample.ts',
    ),
    false,
  );
});
