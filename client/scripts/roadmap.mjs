// docs/releases/ROADMAP.md + docs/backlog -> the block “What is next” of the Release notes
// page (S10.51). People write the titles, the order and the stories; the status comes from the
// backlog, so a finished item leaves the page without an edit.
import { readdirSync, readFileSync } from 'node:fs';

const ITEM = /^- \*\*([^*]+)\*\*\s*(.*)$/;
const STORY_LINK = /\[(S\d+\.\d+)\]\(([^)]*)\)/g;
const STATUS_ROW = /^\|\s*(\S+)\s*\|\s*\[(S\d+\.\d+)\]\(/;

// The page is public: only epics about features of the site may be named. The security epics
// stay out, an open finding there must not be announced.
const EPICS = ['E10-product-features', 'E14-tags', 'E15-media'];

export function parseStatuses(index) {
  const rows = index.split('\n').map(line => STATUS_ROW.exec(line));
  return new Map(rows.filter(Boolean).map(([, mark, id]) => [id, mark]));
}

/** `started`: ids of open stories that already have a met criterion. */
export function roadmapOf(text, statuses, started) {
  return text
    .split('\n')
    .map(line => ITEM.exec(line.trim()))
    .filter(Boolean)
    .map(([, title, rest]) => {
      const stories = [...rest.matchAll(STORY_LINK)];
      if (stories.length === 0)
        throw new Error(`ROADMAP.md: "${title}" has no stories`);
      for (const [, id, path] of stories) {
        if (!EPICS.some(epic => path === `../backlog/${epic}/${id}.md`))
          throw new Error(
            `ROADMAP.md: ${id} is not a story of ${EPICS.join(', ')}`,
          );
        if (!statuses.has(id))
          throw new Error(`ROADMAP.md: ${id} is not in the backlog`);
      }
      const ids = stories.map(([, id]) => id);
      const isDone = id => statuses.get(id) === '✅';
      const open = ids.filter(id => !isDone(id) && statuses.get(id) !== '⛔');
      const begun = ids.some(isDone) || open.some(id => started.has(id));
      return {
        title: title.trim(),
        lead: rest.slice(0, rest.indexOf('[S')).trim(),
        status: begun ? 'in progress' : 'planned',
        isOpen: open.length > 0,
      };
    })
    .filter(item => item.isOpen)
    .map(({ title, lead, status }) => ({ title, lead, status }));
}

function startedStories(backlog) {
  const files = EPICS.flatMap(epic =>
    readdirSync(`${backlog}/${epic}`).map(name => [epic, name]),
  );
  return new Set(
    files
      .filter(([epic, name]) =>
        /^- \[x\]/m.test(readFileSync(`${backlog}/${epic}/${name}`, 'utf8')),
      )
      .map(([, name]) => name.replace(/\.md$/, '')),
  );
}

export function loadRoadmap(docs) {
  const backlog = `${docs}/backlog`;
  return roadmapOf(
    readFileSync(`${docs}/releases/ROADMAP.md`, 'utf8'),
    parseStatuses(readFileSync(`${backlog}/README.md`, 'utf8')),
    startedStories(backlog),
  );
}
