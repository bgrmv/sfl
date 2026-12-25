// `pnpm dev:client:prod-data [https://address]`: the local client on the prod API,
// read-only (S11.14, see prod-proxy.mjs). Written in Node, not as a shell line, so
// that it starts on Windows without the dev container.
import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildProxyConfig } from './prod-proxy.mjs';

const CLIENT = fileURLToPath(new URL('..', import.meta.url));
const ROOT = join(CLIENT, '..');

/** What to run: the environment of the steps and the arguments of `ng`. */
export function plan([address], env, { hasCertificate }) {
  const PROD_URL = address ?? env.PROD_URL;
  // Throws on a wrong address, before the build
  buildProxyConfig({ PROD_URL });

  const serve = ['serve', '--configuration', 'prod-data'];
  // Empty paths: the dev server makes a self-signed certificate itself
  if (!hasCertificate) serve.push('--ssl-key=', '--ssl-cert=');

  return {
    env: { ...env, PROD_URL, API_URL: '/rest', APP_ENV: 'local' },
    serve,
  };
}

function run(command, args, options) {
  const { status, error } = spawnSync(command, args, {
    stdio: 'inherit',
    ...options,
  });
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}

function main() {
  const hasCertificate = ['localhost.key', 'localhost.crt'].every(file =>
    existsSync(join(ROOT, 'ssl', file)),
  );
  const { env, serve } = plan(process.argv.slice(2), process.env, {
    hasCertificate,
  });

  for (const cache of ['.angular', 'dist']) {
    rmSync(join(CLIENT, cache), { recursive: true, force: true });
  }
  run(process.execPath, ['scripts/set-env.mjs'], { cwd: CLIENT, env });
  // The shell finds pnpm.cmd on Windows; the line is a constant
  run('pnpm build:packages', [], { cwd: ROOT, env, shell: true });
  run(process.execPath, ['node_modules/@angular/cli/bin/ng.js', ...serve], {
    cwd: CLIENT,
    env,
  });
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
