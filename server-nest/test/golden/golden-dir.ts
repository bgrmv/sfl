// Where the golden tests take the anonymized copy of the league (S2.11). The data are not in
// git: CI and a new machine have none, and the tests say so instead of a silent skip.
import { existsSync, readdirSync, writeSync } from 'node:fs';
import { join, resolve } from 'node:path';

const GAMES = 'prod.games.json';
const DUMPS = resolve(__dirname, '../../../_dumps');

export const NO_GOLDEN_DATA =
  'the statistics are NOT checked against the real games: no folder _dumps/prod-*-anonymized ' +
  `with ${GAMES}. Make a copy (docs/development.md) or set SFL_GOLDEN_DIR.`;

/** `SFL_GOLDEN_DIR`, else the newest copy of `_dumps`; `null` when there is none. */
export function findGoldenDir(
  chosen = process.env.SFL_GOLDEN_DIR,
  dumps = DUMPS,
): string | null {
  if (chosen) {
    const dir = resolve(chosen);
    if (existsSync(join(dir, GAMES))) return dir;
    throw new Error(`SFL_GOLDEN_DIR has no ${GAMES}: ${dir}`);
  }
  if (!existsSync(dumps)) return null;
  // The date is in the name: prod-2026-12-23-2339-anonymized
  const newest = readdirSync(dumps)
    .filter(name => /^prod-\d.*-anonymized$/.test(name))
    .filter(name => existsSync(join(dumps, name, GAMES)))
    .sort()
    .at(-1);
  return newest ? join(dumps, newest) : null;
}

/** Past `silent: 'passed-only'` of Vitest: it hides the console of a passed or skipped test. */
export const say = (text: string) => writeSync(2, `\ngolden: ${text}\n`);
