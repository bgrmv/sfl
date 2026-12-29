// Only an image that was checked and signed gets to the server, and nothing typed into a form
// becomes a command there (S13.12)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const url = path => new URL(`../${path}`, import.meta.url);
const read = path => readFileSync(url(path), 'utf8');
const deploy = read('.github/workflows/deploy.yml');
const server = read('.github/workflows/deploy-env.yml');

/** The text of a job, from its name to the next one. */
const job = (text, name) =>
  text.split(/^(?= {2}[\w-]+:$)/m).find(part => part.startsWith(`  ${name}:`));

const step = name => {
  const part = server
    .split(/^(?= {6}- )/m)
    .find(s => s.includes(`- name: ${name}\n`));
  assert.ok(part, name);
  return part;
};
const script = name =>
  step(name)
    .split(/^ {8}run: \|\n/m)[1]
    .replace(/^ {10}/gm, '');

describe('the tag of a deploy', () => {
  const check = (TAG, DIGEST = '') =>
    spawnSync('bash', ['-e', '-c', script('Check the tag')], {
      env: { PATH: process.env.PATH, TAG, DIGEST },
    }).status;
  const tag = `sha-${'0a'.repeat(20)}`;
  const digest = `sha256:${'0a'.repeat(32)}`;

  it('is sha- and a full commit', () => {
    assert.equal(check(tag), 0);
    assert.equal(check(tag, digest), 0);
  });

  it('is nothing else', () => {
    for (const bad of [
      '',
      'main',
      'sha-0a0a0a0',
      tag.toUpperCase(),
      `${tag}0`,
      ` ${tag}`,
      `${tag}\nmain`,
      `main\n${tag}`,
      `${tag}'; id; '`,
      `${tag}$(id)`,
    ])
      assert.equal(check(bad), 1, JSON.stringify(bad));
    for (const bad of ['sha256:0a', `${digest}\nx`, `${digest}'`])
      assert.equal(check(tag, bad), 1, JSON.stringify(bad));
  });

  it('is checked before anything else runs', () => {
    assert.match(
      server,
      /^ {4}steps:\n(?: {6}#.*\n)* {6}- name: Check the tag$/m,
    );
  });

  it('goes to the server as a file, not inside a command', () => {
    for (const [, command] of server.matchAll(/ssh vps ("[^"]*"|'[^']*')/g))
      assert.doesNotMatch(command, /TAG|DIGEST/);
    // `${{ }}` would paste the text into the script before the shell reads it
    for (const text of [server, deploy])
      for (const [run] of text.matchAll(/run: (?:\|\n(?: {10}.*\n|\n)+|.+)/g))
        assert.doesNotMatch(run, /\$\{\{/);
  });
});

describe('the image of a deploy', () => {
  it('is signed, and the deploy asks for the signature before it opens ssh', () => {
    assert.match(
      job(deploy, 'image'),
      /uses: actions\/attest-build-provenance@/,
    );
    assert.match(job(deploy, 'image'), /^ {10}sbom: true$/m);
    const verify = server.indexOf('gh attestation verify');
    assert.ok(verify > 0 && verify < server.indexOf('- name: Prepare ssh'));
  });

  it('is named by its digest', () => {
    assert.match(
      job(deploy, 'deploy-release'),
      /digest: \$\{\{ needs\.image\.outputs\.digest \}\}/,
    );
    assert.match(server, /SFL_TAG=\$TAG@\$digest/);
  });

  it('becomes `main` only after the check', () => {
    assert.doesNotMatch(job(deploy, 'image'), /:main\b/);
    assert.match(job(deploy, 'tag-main'), /needs: \[check, image\]/);
  });
});

describe('the workflows', () => {
  const files = readdirSync(url('.github/workflows'));

  it('use actions pinned to a commit, and Dependabot renews them', () => {
    for (const file of files)
      for (const [, action] of read(`.github/workflows/${file}`).matchAll(
        /uses: (.+)$/gm,
      ))
        if (!action.startsWith('./'))
          assert.match(
            action,
            /^[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/,
            file,
          );
    assert.match(
      read('.github/dependabot.yml'),
      /package-ecosystem: github-actions$/m,
    );
  });

  it('give the deploy job no right to write', () => {
    const rights = server.match(/^ {4}permissions:\n((?: {6}.*\n)+)/m)[1];
    assert.match(rights, /contents: read/);
    assert.doesNotMatch(rights, /write/);
    assert.match(deploy, /^permissions: \{\}$/m);
  });
});
