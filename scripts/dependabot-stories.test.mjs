// Dependabot alerts become backlog stories, one per package, without details (S8.33)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { planStories } from './dependabot-stories.mjs';

const alert = (number, name, fixed, severity = 'medium', extra = {}) => ({
  number,
  state: 'open',
  html_url: `https://github.com/o/r/security/dependabot/${number}`,
  dependency: {
    package: { ecosystem: 'npm', name },
    manifest_path: 'server-nest/pnpm-lock.yaml',
  },
  security_advisory: {
    ghsa_id: 'GHSA-aaaa-bbbb-cccc',
    cve_id: 'CVE-2026-0001',
    severity,
    summary: 'Remote attack through a crafted header',
  },
  security_vulnerability: {
    severity,
    first_patched_version: fixed && { identifier: fixed },
  },
  ...extra,
});

const index = `| Эпик 8 — Безопасность и персональные данные     | [E08-security-privacy/](E08-security-privacy/)       |        2         |
| Эпик 9 — Наблюдаемость                          | [E09-observability/](E09-observability/)             |         3         |

Всего историй: 5, из них отменено: 1.

## Эпик 8 — Безопасность и персональные данные

| Статус | ID                                   | История                 | Приоритет | Размер | Зависит от |
| :----: | ------------------------------------ | ----------------------- | :-------: | :----: | ---------- |
|   ✅   | [S8.1](E08-security-privacy/S8.1.md) | Роли                    |    P2     |   M    | —          |
|   ❌   | [S8.2](E08-security-privacy/S8.2.md) | Вход                    |    P2     |   S    | —          |

## Эпик 9 — Наблюдаемость

| Статус | ID                              | История | Приоритет | Размер | Зависит от                           |
| :----: | ------------------------------- | ------- | :-------: | :----: | ------------------------------------ |
|   ✅   | [S9.1](E09-observability/S9.1.md) | Журнал  |    P3     |   S    | [S8.2](E08-security-privacy/S8.2.md) |
|   ✅   | [S9.2](E09-observability/S9.2.md) | Тревога |    P3     |   S    | [S8.3](E08-security-privacy/S8.3.md) |
`;

const base = { stories: {}, index, usedIds: ['S8.1', 'S8.2'] };
const apply = (state, plan) => ({
  stories: { ...state.stories, ...plan.stories },
  index: plan.index,
  usedIds: [...state.usedIds, ...plan.created],
});

describe('planStories', () => {
  it('makes one story for all alerts of a package', () => {
    const plan = planStories({
      ...base,
      alerts: [
        alert(2, 'webpack', '5.94.0'),
        alert(4, 'webpack', '5.104.1', 'low'),
        alert(3, 'webpack', '5.104.0', 'low'),
      ],
    });
    assert.deepEqual(plan.created, ['S8.3']);
    const text = plan.stories['S8.3'];
    assert.match(text, /^# S8\.3 — Обновить пакет webpack$/m);
    assert.match(text, /5\.104\.1/);
    assert.match(text, /server-nest\/pnpm-lock\.yaml/);
    assert.match(text, /\*\*Приоритет:\*\* P2/);
    assert.match(text, /security\/dependabot\/2/);
  });

  it('publishes no details of an open vulnerability', () => {
    const { stories, index: next } = planStories({
      ...base,
      alerts: [alert(1, 'a', '1.0.0', 'critical'), alert(2, 'b', null, 'high')],
    });
    const all = Object.values(stories).join('\n') + next;
    assert.doesNotMatch(
      all,
      /GHSA|CVE|crafted|critical|high|критич|нет исправ/i,
    );
  });

  it('adds the rows after the last story of the epic and raises both counters', () => {
    const plan = planStories({
      ...base,
      alerts: [alert(1, 'a', '1.0.0', 'high'), alert(2, 'b', '2.0.0', 'low')],
    });
    const lines = plan.index.split('\n');
    const at = lines.findIndex(l => l.includes('[S8.2]'));
    assert.match(lines[at + 1], /❌.*\[S8\.3\].*Обновить пакет a .*P1/);
    assert.match(lines[at + 2], /❌.*\[S8\.4\].*Обновить пакет b .*P3/);
    assert.match(plan.index, /E08-security-privacy\/\) +\| +4 +\|/);
    assert.match(plan.index, /Всего историй: 7, из них отменено: 1\./);
  });

  it('writes the status the same way under a row with another icon', () => {
    const paused = base.index.replace('|   ❌   | [S8.2]', '|   ⏸    | [S8.2]');
    const plan = planStories({
      ...base,
      index: paused,
      alerts: [alert(1, 'a', '1.0.0')],
    });
    assert.match(plan.index, /^\|   ❌   \| \[S8\.3\]/m);
  });

  it('changes nothing on the second run', () => {
    const alerts = [alert(1, 'a', '1.0.0')];
    const state = apply(base, planStories({ ...base, alerts }));
    const plan = planStories({ ...state, alerts });
    assert.deepEqual(plan.stories, {});
    assert.equal(plan.index, state.index);
  });

  it('adds a new alert to the open story of the same package', () => {
    const state = apply(
      base,
      planStories({ ...base, alerts: [alert(1, 'a', '1.0.0', 'low')] }),
    );
    const plan = planStories({
      ...state,
      alerts: [alert(1, 'a', '1.0.0', 'low'), alert(5, 'a', '1.2.0', 'high')],
    });
    assert.deepEqual(plan.created, []);
    assert.deepEqual(plan.updated, ['S8.3']);
    assert.match(plan.stories['S8.3'], /1\.2\.0/);
    assert.match(plan.stories['S8.3'], /\*\*Приоритет:\*\* P1/);
    assert.match(plan.index, /\[S8\.3\].*P1/);
    const again = planStories({
      ...apply(state, plan),
      alerts: [alert(1, 'a', '1.0.0', 'low'), alert(5, 'a', '1.2.0', 'high')],
    });
    assert.deepEqual(again.stories, {});
  });

  it('keeps what people wrote in the open story', () => {
    const state = apply(
      base,
      planStories({ ...base, alerts: [alert(1, 'a', '1.0.0')] }),
    );
    state.stories['S8.3'] += '\n- Заметка агента.\n';
    const plan = planStories({
      ...state,
      alerts: [alert(1, 'a', '1.0.0'), alert(5, 'a', '1.2.0')],
    });
    assert.match(plan.stories['S8.3'], /Заметка агента/);
  });

  it('makes a new story when the old one of the package is closed', () => {
    const state = apply(
      base,
      planStories({ ...base, alerts: [alert(1, 'a', '1.0.0')] }),
    );
    state.index = state.index.replace(/❌(.*\[S8\.3\])/, '✅$1');
    // GitHub has not closed the old alert yet: nothing new
    const same = planStories({ ...state, alerts: [alert(1, 'a', '1.0.0')] });
    assert.deepEqual(same.created, []);
    const plan = planStories({ ...state, alerts: [alert(9, 'a', '3.0.0')] });
    assert.deepEqual(plan.created, ['S8.4']);
  });

  it('does not take a number used in another branch', () => {
    const plan = planStories({
      ...base,
      usedIds: [...base.usedIds, 'S8.7', 'S10.99'],
      alerts: [alert(1, 'a', '1.0.0')],
    });
    assert.deepEqual(plan.created, ['S8.8']);
  });

  it('skips alerts that are not open', () => {
    const closed = alert(1, 'a', '1.0.0', 'high', { state: 'auto_dismissed' });
    assert.deepEqual(planStories({ ...base, alerts: [closed] }).created, []);
  });

  it('refuses a package name that could break the page', () => {
    assert.throws(() =>
      planStories({ ...base, alerts: [alert(1, 'a](x) | <b>', '1.0.0')] }),
    );
  });

  it('does not count the numbers of its own abandoned branch', () => {
    const workflow = readFileSync(
      fileURLToPath(
        new URL('../.github/workflows/dependabot-stories.yml', import.meta.url),
      ),
      'utf8',
    );
    assert.match(
      workflow,
      /git update-ref -d "refs\/remotes\/origin\/\$BRANCH"/,
    );
  });

  it('understands the real index', () => {
    const real = readFileSync(
      fileURLToPath(new URL('../docs/backlog/README.md', import.meta.url)),
      'utf8',
    );
    const plan = planStories({
      stories: {},
      index: real,
      usedIds: ['S8.90'],
      alerts: [alert(1, 'a', '1.0.0')],
    });
    const lines = plan.index.split('\n');
    const at = lines.findIndex(l => l.includes('[S8.91]'));
    assert.match(lines[at - 1], /^\|[^|]+\| \[S8\.\d+\]/);
    const same = lines.find(l => /^\|   ❌   \| \[S8\./.test(l));
    assert.equal(lines[at].length, same.length);
  });
});
