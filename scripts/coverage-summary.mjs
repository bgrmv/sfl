#!/usr/bin/env node
// Test coverage as a table (S2.7): what is covered and the floor it must not go below.
// Reads the json-summary reports in coverage/, which `pnpm check` leaves behind. In CI the
// table goes to the summary page of the run ($GITHUB_STEP_SUMMARY), locally to the console.
// It only shows: the tests themselves fail below a floor from coverage-thresholds.json.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const NAMES = {
  domain: 'League rules (`packages/domain`)',
  server: 'Server (`server-nest`)',
  client: 'Client (`client`)',
};

/** `reports[part]` is the `total` of a json-summary report, or undefined when the part did not run */
export function coverageTable(floors, reports) {
  const cell = (part, metric) => {
    const measured = reports[part]?.[metric]?.pct;
    if (typeof measured !== 'number') return 'not measured';
    const floor = floors[part][metric];
    return `${measured < floor ? '❌' : '✅'} ${measured}% (floor ${floor}%)`;
  };
  return [
    '## Test coverage',
    '',
    '| Part | Lines | Branches |',
    '| --- | --- | --- |',
    ...Object.keys(floors).map(
      part =>
        `| ${NAMES[part] ?? part} | ${cell(part, 'lines')} | ${cell(part, 'branches')} |`,
    ),
    '',
  ].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const read = path => JSON.parse(readFileSync(join(root, path), 'utf8'));
  const floors = read('coverage-thresholds.json');
  const reports = {};
  for (const part of Object.keys(floors)) {
    const path = `coverage/${part}/coverage-summary.json`;
    if (existsSync(join(root, path))) reports[part] = read(path).total;
  }
  const table = coverageTable(floors, reports);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, table);
  else console.log(table);
}
