import { defineConfig } from 'vitest/config';
import floors from '../../coverage-thresholds.json' with { type: 'json' };

export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // Measured with the tool of the server: pnpm --filter ./server-nest run test:coverage:domain
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary'],
      include: ['src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.fixtures.ts'],
      reportsDirectory: '../../coverage/domain',
      thresholds: floors.domain,
    },
  },
});
