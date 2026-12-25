// One deploy waits for the owner, the newest one (S10.183).
//   start: starts "Deploy to production" for this merge, waits until GitHub shows the run,
//          then cancels the older deploys that have not begun
//   guard: the first step of a deploy, stops it when a newer one has been started
// The order makes it safe. A deploy approved in the same second either begins after the newer
// run is there, then `guard` stops it before it touches the server, or it began before, then
// `start` sees it running and leaves it alone.
import { fileURLToPath } from 'node:url';

const WORKFLOW = 'deploy.yml';
const DEPLOY_JOB = /(^|\/ )Deploy .+ to production$/;

export const isRollback = run => run.display_title.startsWith('Rollback');

// The owner starts a rollback by hand: a merge must not take it away
export function replaceable(runs, newest) {
  return runs.filter(
    run =>
      run.run_number < newest && run.status !== 'completed' && !isRollback(run),
  );
}

export function deployBegan(jobs) {
  return jobs.some(
    job =>
      DEPLOY_JOB.test(job.name) &&
      ['in_progress', 'completed'].includes(job.status),
  );
}

export function newerDeploy(runs, number) {
  return runs.find(
    run =>
      run.run_number > number &&
      !isRollback(run) &&
      // Cancelled or failed: it will not reach the server
      (run.status !== 'completed' || run.conclusion === 'success'),
  );
}

export function github({ repo, token, fetch = globalThis.fetch }) {
  return async (method, path, body) => {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/actions/${path}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
        },
        body: body && JSON.stringify(body),
      },
    );
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status}`);
    const text = await res.text();
    return text ? JSON.parse(text) : undefined;
  };
}

const listRuns = async api =>
  (await api('GET', `workflows/${WORKFLOW}/runs?per_page=50`)).workflow_runs;

export async function start({ api, inputs, wait, log = console.log }) {
  const before = Math.max(0, ...(await listRuns(api)).map(r => r.run_number));
  await api('POST', `workflows/${WORKFLOW}/dispatches`, {
    ref: 'main',
    inputs,
  });

  let runs = [];
  let started;
  for (let i = 0; i < 30 && !started; i++) {
    await wait();
    runs = await listRuns(api);
    started = runs.find(r => r.run_number > before && !isRollback(r));
  }
  if (!started) throw new Error('the deploy has not appeared in the list');
  log(`started: ${started.display_title}`);

  for (const run of replaceable(runs, started.run_number)) {
    const { jobs } = await api('GET', `runs/${run.id}/jobs?per_page=100`);
    if (deployBegan(jobs)) {
      log(`left alone, it is on its way: ${run.display_title}`);
      continue;
    }
    try {
      await api('POST', `runs/${run.id}/cancel`);
      log(`replaced: ${run.display_title}`);
    } catch (error) {
      // It has finished meanwhile, or GitHub cancelled it itself
      log(`not cancelled: ${run.display_title} (${error.message})`);
    }
  }
}

export async function guard({ api, runNumber, log = console.log }) {
  const newer = newerDeploy(await listRuns(api), runNumber);
  if (newer) {
    throw new Error(
      `a newer deploy is there, approve it instead: ${newer.display_title}`,
    );
  }
  log('this is the newest deploy');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { env } = process;
  const api = github({ repo: env.GITHUB_REPOSITORY, token: env.GH_TOKEN });
  try {
    if (process.argv[2] === 'start') {
      await start({
        api,
        inputs: {
          version: env.VERSION,
          title: env.TITLE,
          commit: env.GITHUB_SHA,
        },
        wait: () => new Promise(done => setTimeout(done, 2000)),
      });
    } else if (process.argv[2] === 'guard') {
      await guard({ api, runNumber: Number(env.GITHUB_RUN_NUMBER) });
    } else {
      throw new Error('expected start or guard');
    }
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
