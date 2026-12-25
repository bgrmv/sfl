// The queue of the deploys (S10.183). Run: node --test scripts/deploy-queue.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { guard, start } from './deploy-queue.mjs';

const JOB = 'deploy-release / Deploy v1.0.0 to production';
const run = (run_number, status, more = {}) => ({
  id: run_number * 10,
  run_number,
  status,
  conclusion: status === 'completed' ? 'success' : null,
  display_title: `Deploy 1.${run_number}.0`,
  ...more,
});

// GitHub with a list of runs; a dispatch adds the next one
function fake(runs, jobs = {}, { appears = true, cancelFails = false } = {}) {
  const calls = [];
  const api = async (method, path, body) => {
    calls.push(`${method} ${path}`);
    if (path.endsWith('/dispatches')) {
      if (appears) runs = [run(9, 'pending'), ...runs];
      assert.equal(body.ref, 'main');
    } else if (path.startsWith('workflows/')) {
      return { workflow_runs: runs };
    } else if (path.includes('/jobs')) {
      return { jobs: jobs[path.split('/')[1]] ?? [] };
    } else if (cancelFails) throw new Error('409');
  };
  const cancelled = () =>
    calls.filter(c => c.endsWith('/cancel')).map(c => c.split('/')[1]);
  return { api, calls, cancelled };
}
const go = gh =>
  start({ api: gh.api, inputs: {}, wait: async () => {}, log: () => {} });

test('a deploy that waits for the approval is replaced', async () => {
  const gh = fake([run(8, 'waiting')], {
    80: [{ name: JOB, status: 'waiting' }],
  });
  await go(gh);
  assert.deepEqual(gh.cancelled(), ['80']);
});

test('a deploy still in its checks is replaced too, or it would wait later', async () => {
  const gh = fake([run(8, 'in_progress')], {
    80: [{ name: 'check / check', status: 'in_progress' }],
  });
  await go(gh);
  assert.deepEqual(gh.cancelled(), ['80']);
});

test('a deploy on its way is never cancelled', async () => {
  const gh = fake([run(8, 'in_progress')], {
    80: [{ name: JOB, status: 'in_progress' }],
  });
  await go(gh);
  assert.deepEqual(gh.cancelled(), []);
});

test('a rollback and the finished deploys are left alone', async () => {
  const gh = fake([
    run(8, 'waiting', { display_title: 'Rollback to sha-1' }),
    run(7, 'completed'),
  ]);
  await go(gh);
  assert.deepEqual(gh.cancelled(), []);
});

test('nothing is cancelled before the new deploy is in the list', async () => {
  const gh = fake([run(8, 'waiting')], {}, { appears: false });
  await assert.rejects(go(gh), /has not appeared/);
  assert.deepEqual(gh.cancelled(), []);
});

test('a refused cancel does not fail the start', async () => {
  const gh = fake([run(8, 'waiting')], {}, { cancelFails: true });
  await go(gh);
});

test('an approved deploy stops when a newer one has been started', async () => {
  const { api } = fake([run(9, 'pending'), run(8, 'in_progress')]);
  await assert.rejects(
    guard({ api, runNumber: 8, log: () => {} }),
    /Deploy 1\.9\.0/,
  );
  await guard({ api, runNumber: 9, log: () => {} });
});

test('a newer rollback, a cancelled or a failed deploy does not stop it', async () => {
  const { api } = fake([
    run(11, 'completed', { conclusion: 'failure' }),
    run(10, 'pending', { display_title: 'Rollback to sha-1' }),
    run(9, 'completed', { conclusion: 'cancelled' }),
    run(8, 'in_progress'),
  ]);
  await guard({ api, runNumber: 8, log: () => {} });
});

test('the guard comes before anything that touches the server', () => {
  const yml = readFileSync(
    new URL('../.github/workflows/deploy-env.yml', import.meta.url),
    'utf8',
  );
  const at = yml.indexOf('node scripts/deploy-queue.mjs guard');
  assert.ok(at > 0 && at < yml.indexOf('Prepare ssh'));
  assert.match(yml, /name: Deploy \$\{\{ .+ \}\} to production/);
});
