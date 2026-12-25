// Run by `pnpm check` (step client:releases) with `node --test`.
// docs/releases/ROADMAP.md + the backlog -> the block “What is next” (S10.51).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadRoadmap, parseStatuses, roadmapOf } from './roadmap.mjs';

const at = (id, epic = 'E10-product-features') =>
  `[${id}](../backlog/${epic}/${id}.md)`;
const none = new Set();

describe('parseStatuses', () => {
  it('reads the mark of every story from the index of the backlog', () => {
    const index = `| ✅ | [S10.1](E10-product-features/S10.1.md) | A |
|   ❌   | [S10.2](E10-product-features/S10.2.md)   | B, after [S10.1](x) |
text [S10.3](E10-product-features/S10.3.md)`;
    assert.deepEqual(
      [...parseStatuses(index)],
      [
        ['S10.1', '✅'],
        ['S10.2', '❌'],
      ],
    );
  });
});

describe('roadmapOf', () => {
  const statuses = new Map([
    ['S10.1', '✅'],
    ['S10.2', '❌'],
    ['S10.3', '❌'],
    ['S10.4', '⛔'],
    ['S13.8', '❌'],
  ]);
  const read = (line, started = none) => roadmapOf(line, statuses, started);

  it('is planned while no work is done', () => {
    assert.deepEqual(
      read(`- **Player page** Graphs. ${at('S10.2')}, ${at('S10.3')}`),
      [{ title: 'Player page', lead: 'Graphs.', status: 'planned' }],
    );
  });
  it('is in progress when a story is closed or has a met criterion', () => {
    const closed = read(`- **A** Text. ${at('S10.1')}, ${at('S10.2')}`);
    assert.equal(closed[0].status, 'in progress');
    const started = read(`- **A** Text. ${at('S10.2')}`, new Set(['S10.2']));
    assert.equal(started[0].status, 'in progress');
  });
  it('leaves the list by itself when all its stories are closed or cancelled', () => {
    assert.deepEqual(read(`- **A** Text. ${at('S10.1')}, ${at('S10.4')}`), []);
  });
  it('a cancelled story is not a sign of work', () => {
    const items = read(`- **A** Text. ${at('S10.4')}, ${at('S10.2')}`);
    assert.equal(items[0].status, 'planned');
  });
  it('keeps the order of the file', () => {
    const items = read(
      `- **B** Text. ${at('S10.3')}\n- **A** Text. ${at('S10.2')}`,
    );
    assert.deepEqual(
      items.map(i => i.title),
      ['B', 'A'],
    );
  });
  it('refuses a story outside the product epics: open security work is not public', () => {
    assert.throws(
      () => read(`- **A** Text. ${at('S13.8', 'E13-security-review')}`),
      /S13\.8/,
    );
  });
  it('refuses an unknown story and a line without stories', () => {
    assert.throws(() => read(`- **A** Text. ${at('S10.99')}`), /S10\.99/);
    assert.throws(() => read('- **A** Text.'), /no stories/);
  });
});

describe('docs/releases/ROADMAP.md', () => {
  it('is read with the statuses of the real backlog', () => {
    const docs = new URL('../../docs', import.meta.url).pathname;
    for (const item of loadRoadmap(docs)) {
      assert.ok(item.title && item.lead);
      assert.ok(['planned', 'in progress'].includes(item.status));
    }
  });
});
