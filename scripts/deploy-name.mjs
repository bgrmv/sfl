// The version and the title of the release in this commit, as `key=value` lines for
// $GITHUB_OUTPUT: deploy-start.yml passes them on, and the list of deploys on GitHub shows
// "Deploy 1.107.0: An empty block says what will be here" (S10.172)
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function deployName(root) {
  const { version } = JSON.parse(readFileSync(`${root}/package.json`, 'utf8'));
  const notes = `${root}/docs/releases/${version}.md`;
  // No notes is no reason to stop a deploy: the version alone is enough
  const title = existsSync(notes)
    ? (/^title:[ \t]*(.*)$/m.exec(readFileSync(notes, 'utf8'))?.[1].trim() ??
      '')
    : '';
  return { version, title };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { version, title } = deployName(
    fileURLToPath(new URL('..', import.meta.url)),
  );
  console.log(`version=${version}\ntitle=${title}`);
}
