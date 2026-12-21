// How many Vitest workers the client tests get (S2.10). With `isolate: false` every worker loads
// the shared Angular app once and keeps it: one worker that ran all spec files peaked at ~660 MB.
// Six fixed workers on a 7.5 GB machine with `pnpm dev` and VS Code running pushed it into swap,
// and specs that take under a second alone hit the 30–60 s timeout. So the count follows
// the free memory, not the cores.
import { readFileSync } from 'node:fs';
import os from 'node:os';

/** Peak memory of one worker, with a margin. */
export const WORKER_MB = 700;
/** Memory left for the rest of the machine (below it WSL restarted once). */
export const RESERVE_MB = 700;
/** Past this every worker adds a copy of the app and little speed. */
export const MAX_WORKERS = 4;

/**
 * @param {{ availableMb: number, cpus: number, override?: string }} input
 * @returns {number}
 */
export function testWorkers({ availableMb, cpus, override }) {
  if (override !== undefined && override !== '') {
    if (!/^[1-9]\d*$/.test(override)) {
      throw new Error(
        `SFL_TEST_WORKERS must be a positive whole number, got "${override}"`,
      );
    }
    return Number(override);
  }
  const byMemory = Math.floor((availableMb - RESERVE_MB) / WORKER_MB);
  return Math.max(1, Math.min(byMemory, cpus, MAX_WORKERS));
}

/**
 * MemAvailable from /proc/meminfo: `os.freemem()` leaves out the page cache the kernel gives back,
 * so on Linux it reads far less than there is. Elsewhere `os.freemem()` is the best there is.
 * @param {string | undefined} meminfo
 */
export function availableMb(meminfo) {
  const kb = meminfo && /^MemAvailable:\s+(\d+) kB$/m.exec(meminfo)?.[1];
  return kb ? Number(kb) / 1024 : os.freemem() / 1024 / 1024;
}

function readMeminfo() {
  try {
    return readFileSync('/proc/meminfo', 'utf8');
  } catch {
    return undefined;
  }
}

/** The worker count for this machine now. */
export function testWorkersHere() {
  return testWorkers({
    availableMb: availableMb(readMeminfo()),
    cpus: os.availableParallelism(),
    override: process.env['SFL_TEST_WORKERS'],
  });
}
