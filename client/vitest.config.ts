import { defineConfig } from 'vitest/config';

// `pnpm check` runs on a shared machine: a cold Angular TestBed can pass 5 s when every core is busy,
// so fewer workers and a longer timeout instead of flaky first tests.
export default defineConfig({
  test: { testTimeout: 30000, hookTimeout: 30000, maxWorkers: 6 },
});
