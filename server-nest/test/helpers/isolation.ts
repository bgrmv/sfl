// The files of a worker share one process: the module graph is imported once (S2.9).
// What a file changes in the process it puts back, so that the next file starts clean.
import { createRequire } from 'node:module';
import { afterAll, vi } from 'vitest';

const env = { ...process.env };
const { cache } = createRequire(import.meta.url);

// A deprecated Mongoose call floods the output of scripts and tests and breaks in the next
// major version: the file that makes one fails
const deprecated = new Set<string>();
const onWarning = (warning: Error & { code?: string }) => {
  if (warning.code === 'MONGOOSE') deprecated.add(warning.message);
};
process.on('warning', onWarning);

afterAll(() => {
  process.off('warning', onWarning);
  if (deprecated.size)
    throw new Error(`Mongoose warnings: ${[...deprecated].join(' | ')}`);
  for (const key of Object.keys(process.env)) {
    if (!(key in env)) delete process.env[key];
  }
  Object.assign(process.env, env);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  // The scripts of the project (.devcontainer/*.cjs) read the env as they load
  for (const path of Object.keys(cache)) {
    if (!path.includes('/node_modules/')) delete cache[path];
  }
});
