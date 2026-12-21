// Run by `pnpm check` (step client:test-workers) with `node --test`.
// How many Vitest workers the client tests get: as many as the free memory holds (S2.10).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import os from 'node:os';
import { WORKER_MB, availableMb, testWorkers } from './test-workers.mjs';

const GB = 1024;

describe('testWorkers', () => {
  it('one worker when the dev servers and the editor leave little memory', () => {
    // Measured 2026-12-22: ~1.4 GB available with `pnpm dev` and VS Code running
    assert.equal(testWorkers({ availableMb: 1.4 * GB, cpus: 16 }), 1);
  });

  it('never fewer than one worker, even when memory is already short', () => {
    assert.equal(testWorkers({ availableMb: 200, cpus: 16 }), 1);
  });

  it('one more worker for each worker-sized share of memory above the reserve', () => {
    const few = testWorkers({ availableMb: 2 * GB, cpus: 16 });
    const more = testWorkers({ availableMb: 2 * GB + 2 * WORKER_MB, cpus: 16 });
    assert.equal(more - few, 2);
  });

  it('at most four workers: each loads the whole shared app, more only add memory', () => {
    assert.equal(testWorkers({ availableMb: 14 * GB, cpus: 16 }), 4);
  });

  it('no more workers than cores', () => {
    assert.equal(testWorkers({ availableMb: 14 * GB, cpus: 2 }), 2);
  });

  it('SFL_TEST_WORKERS overrides the estimate', () => {
    assert.equal(
      testWorkers({ availableMb: 1.4 * GB, cpus: 16, override: '3' }),
      3,
    );
  });

  it('refuses an override that is not a positive whole number', () => {
    for (const override of ['0', '-1', 'two', '1.5']) {
      assert.throws(
        () => testWorkers({ availableMb: 4 * GB, cpus: 16, override }),
        /SFL_TEST_WORKERS/,
      );
    }
  });

  it('an empty override counts as unset', () => {
    assert.equal(testWorkers({ availableMb: 200, cpus: 16, override: '' }), 1);
  });
});

describe('availableMb', () => {
  it('reads MemAvailable, which counts the page cache the kernel gives back', () => {
    const meminfo =
      'MemTotal:        7864320 kB\nMemFree:          262144 kB\nMemAvailable:    1433600 kB\n';
    assert.equal(availableMb(meminfo), 1400);
  });

  it('falls back to the free memory without /proc/meminfo or MemAvailable in it', () => {
    for (const meminfo of [undefined, 'MemTotal:        7864320 kB\n']) {
      const mb = availableMb(meminfo);
      assert.ok(mb > 0 && mb <= os.totalmem() / 1024 / 1024, String(mb));
    }
  });
});
