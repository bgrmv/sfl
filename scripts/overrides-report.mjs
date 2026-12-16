#!/usr/bin/env node
// Which pnpm.overrides are still needed (S1.14).
// For every package with overrides it resolves the dependency tree again without them,
// in a temporary folder (pnpm install --lockfile-only, needs the npm registry), and
// checks each rule: "needed" if the tree without overrides holds a version that the rule
// matches and its target does not allow; otherwise the rule changes nothing.
// Reads only; package.json and lockfiles in the repository are not touched.
//
//   pnpm overrides:report                  all packages with overrides
//   pnpm overrides:report server-nest      one package
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// --- versions and ranges: only the forms overrides use (<, <=, >, >=, =, ^, ~, x, *, ||) ---

export function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/.exec(String(v).trim());
  return m ? { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ?? '' } : null;
}

export function compare(a, b) {
  for (const k of ['major', 'minor', 'patch']) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  if (a.pre === b.pre) return 0;
  if (!a.pre) return 1;
  if (!b.pre) return -1;
  return a.pre < b.pre ? -1 : 1;
}

// A partial version (1, 1.2, 1.x) as the lowest version it covers and the number of given parts
function partial(s) {
  const parts = s.replace(/^v/, '').split('-')[0].split('.');
  const given = parts.findIndex((p) => p === '' || p === 'x' || p === 'X' || p === '*');
  const n = given === -1 ? Math.min(parts.length, 3) : given;
  const nums = [0, 1, 2].map((i) => (i < n ? Number(parts[i]) : 0));
  if (nums.some(Number.isNaN)) return null;
  const pre = n === 3 ? (s.split('-').slice(1).join('-') ?? '') : '';
  return { v: { major: nums[0], minor: nums[1], patch: nums[2], pre }, n };
}

const bump = (v, part) =>
  part === 0 ? { major: v.major + 1, minor: 0, patch: 0, pre: '' } : part === 1 ? { major: v.major, minor: v.minor + 1, patch: 0, pre: '' } : { ...v, patch: v.patch + 1, pre: '' };

// A comparator as [op, version] pairs that must all hold
function comparator(c) {
  if (c === '' || c === '*' || c === 'x' || c === 'X') return [];
  const m = /^(<=|>=|<|>|=|\^|~)?\s*(.+)$/.exec(c);
  if (!m) return null;
  const [, op = '', rest] = m;
  const p = partial(rest);
  if (!p) return null;
  const { v, n } = p;
  if (n === 0) return op === '<' || op === '>' ? [['<', { major: 0, minor: 0, patch: 0, pre: '0' }]] : [];
  if (op === '^') {
    const part = v.major > 0 || n === 1 ? 0 : v.minor > 0 || n === 2 ? 1 : 2;
    return [['>=', v], ['<', bump(v, part)]];
  }
  if (op === '~') return [['>=', v], ['<', bump(v, n === 1 ? 0 : 1)]];
  if (n < 3) {
    const upper = bump(v, n - 1);
    if (op === '' || op === '=') return [['>=', v], ['<', upper]];
    if (op === '>') return [['>=', upper]];
    if (op === '<=') return [['<', upper]];
  }
  return [[op || '=', v]];
}

export function parseRange(range) {
  const alts = String(range).split('||').map((alt) => {
    const tokens = alt.trim().replace(/(<=|>=|<|>|=|\^|~)\s+/g, '$1').split(/\s+/).filter(Boolean);
    const list = tokens.map(comparator);
    return list.includes(null) ? null : list.flat();
  });
  return alts.includes(null) ? null : alts;
}

const HOLDS = { '<': (c) => c < 0, '<=': (c) => c <= 0, '>': (c) => c > 0, '>=': (c) => c >= 0, '=': (c) => c === 0 };

export function satisfies(version, range) {
  const v = typeof version === 'string' ? parseVersion(version) : version;
  const alts = typeof range === 'string' ? parseRange(range) : range;
  if (!v || !alts) return false;
  return alts.some((alt) => alt.every(([op, w]) => HOLDS[op](compare(v, w))));
}

// --- overrides and lockfiles ---

// "pkg", "pkg@<1.2.3", "@scope/pkg@>=1 <2"; "a>b" (a parent) is not supported here
export function parseSelector(selector) {
  if (selector.includes('>')) {
    const at = selector.indexOf('@', 1);
    if (at === -1 || selector.indexOf('>') < at) return { name: selector, range: null, unsupported: true };
  }
  const at = selector.indexOf('@', 1);
  return at === -1 ? { name: selector, range: '*' } : { name: selector.slice(0, at), range: selector.slice(at + 1) };
}

// Versions per package from the "packages:" section of a pnpm lockfile (v9)
export function lockfileVersions(text) {
  const versions = new Map();
  let inPackages = false;
  for (const line of text.split('\n')) {
    if (/^\S/.test(line)) inPackages = line.startsWith('packages:');
    if (!inPackages) continue;
    const m = /^ {2}'?(@?[^@\s']+)@([^:'(\s]+)/.exec(line);
    if (!m) continue;
    if (!versions.has(m[1])) versions.set(m[1], new Set());
    versions.get(m[1]).add(m[2]);
  }
  return versions;
}

// needed: the tree without overrides holds a version the rule matches and its target refuses
export function checkOverride(selector, target, versions) {
  const { name, range, unsupported } = parseSelector(selector);
  if (unsupported) return { selector, status: 'unknown', reason: 'правило с родителем (a>b) скрипт не проверяет' };
  const targetRange = parseRange(target);
  if (!parseRange(range) || !targetRange) return { selector, status: 'unknown', reason: `диапазон не разобран: ${range} → ${target}` };
  const found = [...(versions.get(name) ?? [])];
  const caught = found.filter((v) => satisfies(v, range) && !satisfies(v, targetRange));
  if (caught.length) return { selector, status: 'needed', reason: `без правила: ${name}@${caught.join(', ')}` };
  const reason = found.length ? `без правила: ${name}@${found.join(', ')}, правило их не меняет` : `${name} не в дереве`;
  return { selector, status: 'unused', reason };
}

// package.json without overrides, workspace links and scripts: those links keep their own lockfiles
export function manifestWithoutOverrides(pkg) {
  const copy = structuredClone(pkg);
  delete copy.pnpm?.overrides;
  delete copy.scripts;
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    for (const [name, spec] of Object.entries(copy[field] ?? {})) if (String(spec).startsWith('workspace:')) delete copy[field][name];
  }
  return copy;
}

function resolveWithoutOverrides(dir) {
  const tmp = mkdtempSync(join(tmpdir(), 'sfl-overrides-'));
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    writeFileSync(join(tmp, 'package.json'), JSON.stringify(manifestWithoutOverrides(pkg), null, 2));
    // the package's own settings (auto-install-peers in client/) change the tree
    if (existsSync(join(dir, '.npmrc'))) copyFileSync(join(dir, '.npmrc'), join(tmp, '.npmrc'));
    const r = spawnSync('pnpm install --lockfile-only --ignore-scripts --ignore-workspace', { cwd: tmp, shell: true, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`pnpm install в ${tmp} упал:\n${r.stdout}${r.stderr}`);
    return lockfileVersions(readFileSync(join(tmp, 'pnpm-lock.yaml'), 'utf8'));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const LABEL = { needed: 'нужен  ', unused: 'лишний ', unknown: '?      ' };

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const all = ['client', 'server-nest', 'packages/schemas', 'packages/domain', '.'];
  const asked = process.argv.slice(2);
  const dirs = asked.length ? asked : all;
  let unused = 0;
  for (const rel of dirs) {
    const overrides = JSON.parse(readFileSync(join(root, rel, 'package.json'), 'utf8')).pnpm?.overrides ?? {};
    if (!Object.keys(overrides).length) {
      if (asked.length) console.log(`${rel}: overrides нет`);
      continue;
    }
    console.log(`\n${rel}: ${Object.keys(overrides).length} правил, дерево без них...`);
    const versions = resolveWithoutOverrides(join(root, rel));
    for (const [selector, target] of Object.entries(overrides)) {
      const r = checkOverride(selector, target, versions);
      if (r.status === 'unused') unused++;
      console.log(`  ${LABEL[r.status]} ${selector} → ${target}  (${r.reason})`);
    }
  }
  if (unused) console.log(`\nЛишних правил: ${unused}. Убери их, затем pnpm install и pnpm check --include-known (audit не должен вырасти).`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
