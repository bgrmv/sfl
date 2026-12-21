import { defineConfig } from 'vitest/config';
import { testWorkersHere } from './scripts/test-workers.mjs';

// The worker count follows the free memory (S2.10): fixed workers pushed a busy machine into swap,
// and specs that take under a second alone hit the timeout. SFL_TEST_WORKERS overrides it.
const maxWorkers = testWorkersHere();
console.log(
  `client tests: ${maxWorkers} Vitest worker(s) for the free memory (SFL_TEST_WORKERS overrides)`,
);

export default defineConfig({
  test: { testTimeout: 30000, hookTimeout: 30000, maxWorkers },
});
