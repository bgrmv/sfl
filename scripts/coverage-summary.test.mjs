// Run by `pnpm check` (step coverage) with `node --test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { coverageTable } from './coverage-summary.mjs';

const floors = JSON.parse(
  readFileSync(new URL('../coverage-thresholds.json', import.meta.url), 'utf8'),
);

describe('coverageTable', () => {
  const total = (lines, branches) => ({
    lines: { pct: lines },
    branches: { pct: branches },
  });

  it('marks what is at its floor or above, and what fell below', () => {
    const table = coverageTable(
      { domain: { lines: 90, branches: 80 } },
      { domain: total(90, 79.9) },
    );
    assert.match(table, /✅ 90% \(floor 90%\) \| ❌ 79\.9% \(floor 80%\)/);
  });

  it('says so when a part was not measured, because the check stopped earlier', () => {
    const table = coverageTable({ client: { lines: 1, branches: 1 } }, {});
    assert.match(table, /not measured \| not measured/);
  });
});

describe('coverage-thresholds.json', () => {
  it('the league rules never go below 80%', () => {
    assert.ok(floors.domain.lines >= 80);
    assert.ok(floors.domain.branches >= 80);
  });

  it('every part has a floor for lines and branches', () => {
    for (const part of ['domain', 'server', 'client'])
      for (const metric of ['lines', 'branches'])
        assert.ok(floors[part][metric] > 0, `${part}.${metric}`);
  });
});
