#!/usr/bin/env node
// Единая локальная проверка (S2.8): lint, типы, тесты, prod-сборка обоих пакетов.
// Не меняет исходники и не ходит в базу. Сборка пишет только в dist/ (в .gitignore).
// Шаги audit:* ходят в реестр npm (pnpm audit), остальные работают без сети.
// secrets:* требуют gitleaks (ставится в dev-container, .devcontainer/install-gitleaks.sh), конфиг .gitleaks.toml (S8.8).
//
//   pnpm check                       до первой ошибки
//   pnpm check --all                 прогнать всё и напечатать сводку
//   pnpm check --skip=client:test    пропустить шаги (через запятую)
//   pnpm check --include-known       включить шаги из KNOWN (они падают по известным причинам)
//   pnpm check --only=server         только пакет (client | server) или шаг (server:test);
//                                    общие пакеты (packages:build) собираются всегда,
//                                    lockfile-ы сверяются всегда (deps:lockfile)
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const STEPS = [
  // Lockfiles match package.json, overrides included: the frozen install of CI and Docker (S1.14).
  // --lockfile-only: nothing is written to node_modules, no network
  {
    id: 'deps:lockfile',
    cwd: '.',
    cmd: 'pnpm install --frozen-lockfile --lockfile-only',
    always: true,
  },
  {
    id: 'deps:overrides',
    cwd: '.',
    cmd: 'node --test scripts/overrides-report.test.mjs',
  },
  // The client and the server read the shared packages from their dist/
  { id: 'packages:build', cwd: '.', cmd: 'pnpm build:packages' },
  {
    id: 'packages:test',
    cwd: '.',
    cmd: 'pnpm --filter "./packages/*" run test',
  },
  // *:test and packages:coverage also fail when the coverage falls below coverage-thresholds.json (S2.7)
  {
    id: 'packages:coverage',
    cwd: 'server-nest',
    cmd: 'pnpm run test:coverage:domain',
  },
  {
    id: 'coverage',
    cwd: '.',
    cmd: 'node --test scripts/coverage-summary.test.mjs',
  },
  {
    id: 'client:lint',
    cwd: 'client',
    cmd: 'node scripts/set-env.mjs && pnpm exec ng lint',
  },
  {
    id: 'client:lint-rules',
    cwd: 'client',
    cmd: 'node --test scripts/lint-rules.test.mjs',
  },
  {
    id: 'client:types',
    cwd: 'client',
    cmd: 'node scripts/set-env.mjs && pnpm exec tsc --noEmit -p tsconfig.app.json && pnpm exec tsc --noEmit -p tsconfig.spec.json',
  },
  {
    id: 'client:contrast',
    cwd: 'client',
    cmd: 'node --test scripts/contrast.test.mjs',
  },
  {
    id: 'client:theme-boot',
    cwd: 'client',
    cmd: 'node --test scripts/theme-boot.test.mjs',
  },
  // A font face without its range is loaded by every page (S12.3)
  {
    id: 'client:fonts',
    cwd: 'client',
    cmd: 'node --test scripts/fonts.test.mjs',
  },
  // The icons are drawn by one script, and the manifest names real files (S10.239)
  {
    id: 'client:icons',
    cwd: 'client',
    cmd: 'node --test scripts/icons.test.mjs',
  },
  // Every key and cookie is on the list the visitor reads (S8.16); the build is checked below
  {
    id: 'client:storage',
    cwd: 'client',
    cmd: 'node --test scripts/browser-storage.test.mjs',
  },
  // No English is left in the parts of the site that are translated (S10.204)
  {
    id: 'client:languages',
    cwd: 'client',
    cmd: 'node --test scripts/untranslated.test.mjs',
  },
  {
    id: 'release',
    cwd: '.',
    cmd: 'node --test scripts/release.test.mjs scripts/deploy-name.test.mjs scripts/deploy-queue.test.mjs',
  },
  {
    id: 'pull-prod',
    cwd: '.',
    cmd: 'node --test scripts/pull-prod.test.mjs scripts/prod-access.test.mjs scripts/child-errors.test.mjs',
  },
  {
    id: 'dependabot',
    cwd: '.',
    cmd: 'node --test scripts/dependabot-stories.test.mjs',
  },
  {
    id: 'edge',
    cwd: '.',
    cmd: 'node --test scripts/edge-headers.test.mjs scripts/container-logs.test.mjs',
  },
  {
    id: 'containers',
    cwd: '.',
    cmd: 'node --test scripts/containers.test.mjs scripts/workflows.test.mjs',
  },
  {
    id: 'client:build-info',
    cwd: 'client',
    cmd: 'node --test scripts/build-info.test.mjs',
  },
  {
    id: 'client:releases',
    cwd: 'client',
    cmd: 'node --test scripts/releases.test.mjs scripts/roadmap.test.mjs',
  },
  {
    id: 'client:test-workers',
    cwd: 'client',
    cmd: 'node --test scripts/test-workers.test.mjs',
  },
  {
    id: 'client:prod-proxy',
    cwd: 'client',
    cmd: 'node --test scripts/prod-proxy.test.mjs scripts/dev-prod-data.test.mjs',
  },
  { id: 'client:fsd', cwd: 'client', cmd: 'pnpm exec steiger ./src' },
  {
    id: 'client:test',
    cwd: 'client',
    cmd: 'pnpm run test:coverage',
  },
  { id: 'client:build', cwd: 'client', cmd: 'pnpm build:prod' },
  // What the libraries bring: keys and other sites in the files of the build (S8.16)
  {
    id: 'client:storage-build',
    cwd: 'client',
    cmd: 'node scripts/browser-storage.mjs',
  },
  { id: 'server:lint', cwd: 'server-nest', cmd: 'pnpm lint:check' },
  {
    id: 'server:types',
    cwd: 'server-nest',
    cmd: 'pnpm exec tsc --noEmit -p tsconfig.json',
  },
  { id: 'server:test', cwd: 'server-nest', cmd: 'pnpm vitest run --coverage' },
  { id: 'server:build', cwd: 'server-nest', cmd: 'pnpm build' },
  { id: 'audit:root', cwd: '.', cmd: 'pnpm audit --audit-level high' },
  { id: 'audit:client', cwd: 'client', cmd: 'pnpm audit --audit-level high' },
  {
    id: 'audit:server',
    cwd: 'server-nest',
    cmd: 'pnpm audit --audit-level high',
  },
  {
    id: 'audit:schemas',
    cwd: 'packages/schemas',
    cmd: 'pnpm audit --audit-level high',
  },
  {
    id: 'audit:domain',
    cwd: 'packages/domain',
    cmd: 'pnpm audit --audit-level high',
  },
  {
    id: 'secrets:test',
    cwd: '.',
    cmd: 'node --test scripts/secrets.test.mjs',
  },
  {
    id: 'secrets:tree',
    cwd: '.',
    cmd: 'gitleaks dir . --no-banner --redact -c .gitleaks.toml',
  },
  {
    id: 'secrets:history',
    cwd: '.',
    cmd: 'gitleaks git . --no-banner --redact -c .gitleaks.history.toml',
  },
];

// Шаги, которые сейчас падают по известным причинам. Пропускаются явно, с выводом причины.
// Когда причина устранена, строку удалить.
const KNOWN = {};

const args = process.argv.slice(2);
const flag = name => args.includes(name);
const opt = name =>
  (args.find(a => a.startsWith(`${name}=`)) ?? '')
    .slice(name.length + 1)
    .split(',')
    .filter(Boolean);
const all = flag('--all');
const includeKnown = flag('--include-known');
const skip = new Set(opt('--skip'));
const only = opt('--only');

const unknown = [...skip, ...only].filter(
  s => !STEPS.some(x => x.id === s || x.id.startsWith(`${s}:`)),
);
if (unknown.length) {
  console.error(
    `Неизвестные шаги: ${unknown.join(', ')}. Доступны: ${STEPS.map(s => s.id).join(', ')}`,
  );
  process.exit(2);
}

const results = [];
let failed = false;
for (const step of STEPS) {
  const selected =
    step.always ||
    step.id.startsWith('packages:') ||
    !only.length ||
    only.some(o => step.id === o || step.id.startsWith(`${o}:`));
  if (!selected) continue;
  const label = step.id.padEnd(16);
  if (skip.has(step.id)) {
    results.push({ step, status: 'пропущен (--skip)' });
    console.log(`${label} пропущен (--skip)`);
    continue;
  }
  if (KNOWN[step.id] && !includeKnown) {
    results.push({ step, status: `пропущен: ${KNOWN[step.id]}` });
    console.log(`${label} пропущен: ${KNOWN[step.id]}`);
    continue;
  }
  const started = Date.now();
  const r = spawnSync(step.cmd, {
    cwd: join(root, step.cwd),
    shell: true,
    encoding: 'utf8',
  });
  const secs = Math.round((Date.now() - started) / 1000);
  if (r.status === 0) {
    results.push({ step, status: 'ок', secs });
    console.log(`${label} ок (${secs} с)`);
    // The output of a passed step is hidden, but a comparison that did not run must be seen (S2.11)
    for (const line of (r.stderr ?? '').split('\n'))
      if (line.startsWith('golden: ')) console.log(`  ${line}`);
  } else {
    failed = true;
    results.push({ step, status: 'упал', secs });
    console.log(`${label} упал (${secs} с)`);
    process.stdout.write(
      `${r.stdout ?? ''}${r.stderr ?? ''}`.split('\n').slice(-40).join('\n') +
        '\n',
    );
    if (!all) process.exit(1);
  }
}

if (all) {
  console.log('\nСводка:');
  for (const { step, status } of results)
    console.log(`  ${step.id.padEnd(16)} ${status}`);
}
process.exit(failed ? 1 : 0);
