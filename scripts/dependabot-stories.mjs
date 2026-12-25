// Turns open Dependabot alerts into backlog stories, one per package (S8.33).
//   node scripts/dependabot-stories.mjs <alerts.json> [--dry-run]
// alerts.json: `gh api --paginate --slurp "repos/{owner}/{repo}/dependabot/alerts?state=open&per_page=100"`.
// The repository and the CI logs are public: stories say what to update, never what the
// vulnerability is; the output has only story numbers.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FOLDER = 'E08-security-privacy';
const PRIORITY = { critical: 1, high: 1, medium: 2, low: 3 };
const MARKER = /<!-- dependabot: (\S+) ((?:#\d+ ?)+)-->/;
const FIXED = /версия `([^`]+)` или новее/;

const compareVersions = (a, b) =>
  a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
const numbersOf = text => [...text.matchAll(/#(\d+)/g)].map(m => Number(m[1]));
const escapeRegExp = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function groupByPackage(alerts) {
  const groups = new Map();
  for (const a of alerts) {
    if (a.state !== 'open') continue;
    const { ecosystem, name } = a.dependency.package;
    const fixed = a.security_vulnerability?.first_patched_version?.identifier;
    const manifest = a.dependency.manifest_path;
    // Text from outside goes into markdown: only what a package, a version and a path need
    for (const value of [ecosystem, name, fixed ?? 'x', manifest]) {
      if (!/^[\w@./+-]+$/.test(value)) throw new Error('unexpected alert data');
    }
    const key = `${ecosystem}/${name}`;
    const group = groups.get(key) ?? { key, name, alerts: [] };
    group.alerts.push({
      number: a.number,
      url: a.html_url,
      fixed,
      manifest,
      priority: PRIORITY[a.security_advisory.severity] ?? 1,
    });
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
}

const latest = versions =>
  versions.filter(Boolean).sort(compareVersions).at(-1);
const alertLink = a => `[№ ${a.number}](${a.url})`;
const versionAc = fixed =>
  fixed
    ? `- [ ] Во всех lockfile-ах версия \`${fixed}\` или новее.`
    : '- [ ] Пакет обновлён, заменён или убран, как советует предупреждение.';

function storyText(id, group) {
  const alerts = [...group.alerts].sort((a, b) => a.number - b.number);
  const priority = Math.min(...alerts.map(a => a.priority));
  const manifests = [...new Set(alerts.map(a => a.manifest))].sort();
  return `# ${id} — Обновить пакет ${group.name}

**Эпик:** 8 — Безопасность и персональные данные · **Статус:** в [индексе бэклога](../README.md)

**Приоритет:** P${priority} · **Размер:** S · **Зависит от:** —

**DESC:** Как владелец сайта, я хочу обновить пакет \`${group.name}\`, чтобы закрыть предупреждения Dependabot.

**ACs:**

${versionAc(latest(alerts.map(a => a.fixed)))}
- [ ] \`pnpm check\` проходит, временные \`overrides\` записаны в [development.md](../../development.md#pnpm-overrides).
- [ ] После слияния предупреждения на GitHub закрылись сами.

## Заметки

- Где пакет: ${manifests.map(m => `\`${m}\``).join(', ')}.
- Историю завёл робот ([S8.33](S8.33.md)). Предупреждения, видны только владельцу: ${alerts.map(alertLink).join(', ')}. Пока история открыта, подробности из них сюда не переносить: репозиторий публичный.

<!-- dependabot: ${group.key} ${alerts.map(a => `#${a.number}`).join(' ')} -->
`;
}

function extendStory(text, fresh) {
  const alerts = [...fresh].sort((a, b) => a.number - b.number);
  const oldFixed = FIXED.exec(text)?.[1];
  const fixed = latest([oldFixed, ...alerts.map(a => a.fixed)]);
  const oldPriority = Number(/\*\*Приоритет:\*\* P(\d)/.exec(text)?.[1] ?? 4);
  const priority = Math.min(oldPriority, ...alerts.map(a => a.priority));
  let next = text.replace(/(\*\*Приоритет:\*\* P)\d/, `$1${priority}`);
  if (fixed && oldFixed)
    next = next.replace(FIXED, () => `версия \`${fixed}\` или новее`);
  const manifests = [...new Set(alerts.map(a => a.manifest))].sort();
  const note = `- Новые предупреждения: ${alerts.map(alertLink).join(', ')} (${manifests.map(m => `\`${m}\``).join(', ')})${fixed ? `, нужна версия \`${fixed}\` или новее` : ''}.`;
  next = next.replace(
    MARKER,
    (_, key, numbers) =>
      `${note}\n\n<!-- dependabot: ${key} ${numbers.trim()} ${alerts.map(a => `#${a.number}`).join(' ')} -->`,
  );
  return { text: next, priority };
}

// By the ID column: other tables have the same links in "Зависит от"
const idOf = line => /^\|[^|]*\| \[(S\d+\.\d+)\]\(/.exec(line)?.[1];
const rowOf = (index, id) => index.split('\n').find(l => idOf(l) === id);

function setPriority(index, id, priority) {
  const row = rowOf(index, id);
  return row
    ? index.replace(row, () =>
        row.replace(/(\|\s+)P\d(\s+\|)/, `$1P${priority}$2`),
      )
    : index;
}

function addRows(index, rows) {
  if (!rows.length) return index;
  const lines = index.split('\n');
  const last = lines.findLastIndex(l => idOf(l)?.startsWith('S8.'));
  if (last < 0) throw new Error('no table of epic 8 in the index');
  const widths = lines[last]
    .split('|')
    .slice(1, -1)
    .map(c => c.length);
  const [status, , , , size] = lines[last].split('|').slice(1, -1);
  const pad = (text, i) => ` ${text} `.padEnd(widths[i]);
  const added = rows.map(
    ({ id, name, priority }) =>
      `|${status.replace(/\S+/, '❌')}|${pad(`[${id}](${FOLDER}/${id}.md)`, 1)}|${pad(`Обновить пакет ${name}`, 2)}|${`    P${priority}`.padEnd(widths[3])}|${size.replace(/\S/, 'S')}|${pad('—', 5)}|`,
  );
  lines.splice(last + 1, 0, ...added);

  const raise = (text, pattern) => {
    if (!pattern.test(text)) throw new Error('no story counter in the index');
    return text.replace(pattern, (_, before, count) => {
      const next = String(Number(count) + rows.length);
      return before + next.padStart(count.length);
    });
  };
  return raise(
    raise(
      lines.join('\n'),
      new RegExp(`(\\(${escapeRegExp(FOLDER)}/\\)\\s*\\|\\s*)(\\d+)`),
    ),
    /(Всего историй: )(\d+)/,
  );
}

// stories: id → text of the epic's files; usedIds: story numbers of every branch
export function planStories({ alerts, stories, index, usedIds }) {
  const known = Object.entries(stories).flatMap(([id, text]) => {
    const marker = MARKER.exec(text);
    if (!marker) return [];
    const open = !/✅|⛔/.test(rowOf(index, id) ?? '');
    return [{ id, text, open, key: marker[1], numbers: numbersOf(marker[2]) }];
  });
  let number = Math.max(
    0,
    ...usedIds.map(id => Number(/^S8\.(\d+)$/.exec(id)?.[1] ?? 0)),
  );
  const plan = { stories: {}, created: [], updated: [], index };
  const rows = [];

  for (const group of groupByPackage(alerts)) {
    const mine = known.filter(s => s.key === group.key);
    const seen = new Set(mine.flatMap(s => s.numbers));
    const fresh = group.alerts.filter(a => !seen.has(a.number));
    if (!fresh.length) continue;
    const openStory = mine.find(s => s.open);
    if (openStory) {
      const { text, priority } = extendStory(openStory.text, fresh);
      plan.stories[openStory.id] = text;
      plan.updated.push(openStory.id);
      plan.index = setPriority(plan.index, openStory.id, priority);
      continue;
    }
    const id = `S8.${++number}`;
    plan.stories[id] = storyText(id, { ...group, alerts: fresh });
    plan.created.push(id);
    rows.push({
      id,
      name: group.name,
      priority: Math.min(...fresh.map(a => a.priority)),
    });
  }
  plan.index = addRows(plan.index, rows);
  return plan;
}

function main([file, ...flags]) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8' });
  const folder = join(root, 'docs/backlog', FOLDER);
  const indexPath = join(root, 'docs/backlog/README.md');

  const stories = Object.fromEntries(
    readdirSync(folder)
      .filter(f => /^S8\.\d+\.md$/.test(f))
      .map(f => [f.slice(0, -3), readFileSync(join(folder, f), 'utf8')]),
  );
  const branches = git('for-each-ref', '--format=%(refname)', 'refs/remotes');
  const usedIds = [
    ...Object.keys(stories),
    ...branches
      .split('\n')
      .filter(Boolean)
      .flatMap(ref =>
        git('ls-tree', '--name-only', ref, `docs/backlog/${FOLDER}/`).split(
          '\n',
        ),
      )
      .map(path => /(S8\.\d+)\.md$/.exec(path)?.[1])
      .filter(Boolean),
  ];
  const plan = planStories({
    alerts: JSON.parse(readFileSync(file, 'utf8')).flat(),
    stories,
    index: readFileSync(indexPath, 'utf8'),
    usedIds,
  });

  console.log(`new stories: ${plan.created.join(', ') || 'none'}`);
  console.log(`updated stories: ${plan.updated.join(', ') || 'none'}`);
  if (flags.includes('--dry-run')) return;
  for (const [id, text] of Object.entries(plan.stories))
    writeFileSync(join(folder, `${id}.md`), text);
  writeFileSync(indexPath, plan.index);
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  main(process.argv.slice(2));
