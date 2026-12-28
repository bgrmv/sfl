// The logs of every container on the VPS are rotated, so they never fill the disk (S9.2)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/** The text of each service of a compose file, by its name. */
function services(text) {
  const [, block] = text.match(/^services:\n((?:[ #].*\n|\n)*)/m) ?? [];
  assert.ok(block, 'no services');
  return block
    .split(/^(?= {2}[\w-]+:$)/m)
    .filter(part => /^ {2}[\w-]+:$/m.test(part))
    .map(part => [part.match(/^ {2}([\w-]+):$/m)[1], part]);
}

for (const [file, names] of [
  ['docker-compose.yml', ['app', 'verify']],
  ['infra/edge/docker-compose.yml', ['caddy']],
]) {
  test(`${file}: the logs of every service have a limit`, () => {
    const found = services(read(file));
    assert.deepEqual(
      found.map(([name]) => name),
      names,
    );
    for (const [name, text] of found) {
      assert.match(text, /^ {4}logging:$/m, name);
      assert.match(text, /^ {8}max-size: \d+m$/m, name);
      assert.match(text, /^ {8}max-file: '\d+'$/m, name);
    }
  });
}
