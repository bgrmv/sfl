import { fileURLToPath } from 'node:url';
import swc from 'unplugin-swc';
import { configDefaults, defineConfig } from 'vitest/config';
import floors from '../coverage-thresholds.json' with { type: 'json' };

export default defineConfig({
  // esbuild cannot emit decorator metadata, which Nest DI needs
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: {
    alias: {
      src: fileURLToPath(new URL('./src', import.meta.url)), // Same as baseUrl imports like 'src/shared/...'
    },
  },
  test: {
    globals: true, // Use global `describe`, `it`, etc.
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'], // Unit tests next to code, API tests in test/
    environment: 'node',
    silent: 'passed-only', // logs of passed tests (Nest, winston) only add noise
    testTimeout: 20_000, // a cold Nest app on a busy machine passes the default 5 s
    hookTimeout: 120_000, // the first run downloads the mongod binary
    // Every API test file starts a whole Nest app: three at a time keep the peak of
    // memory low (with a mongod per file, six brought a 7.5 GB machine down)
    maxWorkers: 3,
    // A new process per file imported Nest, Mongoose and the app again: half of the
    // run (S2.9). The files of a worker share the import; each one leaves the process
    // as it found it (env, spies, globals), and every app has its own database.
    isolate: false,
    setupFiles: ['test/helpers/isolation.ts'],
    globalSetup: ['test/helpers/mongo.global.ts'],

    exclude: [...configDefaults.exclude, 'e2e/**/*'], // Exclude e2e tests from this config
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary'], // json-summary: scripts/coverage-summary.mjs
      include: ['src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.d.ts'],
      reportsDirectory: '../coverage/server',
      thresholds: {
        ...floors.server, // never below what is covered today (S2.7)
        // League calculation rules must stay covered (S2.3)
        'src/entities/games/games.service.ts': { lines: 80, branches: 80 },
      },
    },
  },
});
