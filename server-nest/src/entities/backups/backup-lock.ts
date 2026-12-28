import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * One dump at a time in the volume, also between the app and the container the deploy starts
 * (S6.12). The holder writes the time into the file every few seconds: a lock nobody writes
 * to was left by a killed process.
 */
const NAME = 'dump.lock';
const BEAT = 15_000;
const DEAD_AFTER = 2 * 60_000;
const RETRY = 2_000;

async function isFresh(file: string): Promise<boolean | null> {
  try {
    const beat = Number(await readFile(file, 'utf8'));
    return Date.now() - beat < DEAD_AFTER;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export const isLocked = async (dir: string) =>
  (await isFresh(join(dir, NAME))) === true;

/** The release of the lock; null: somebody else holds it for longer than `wait`. */
export async function acquireLock(
  dir: string,
  wait = 0,
): Promise<(() => Promise<void>) | null> {
  const file = join(dir, NAME);
  const until = Date.now() + wait;
  for (;;) {
    try {
      await writeFile(file, String(Date.now()), { flag: 'wx', mode: 0o600 });
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    if ((await isFresh(file)) === false) {
      // A rename is atomic: only one of two takes a dead lock away
      const dead = `${file}.${process.pid}`;
      await rename(file, dead).then(
        () => rm(dead, { force: true }),
        () => undefined,
      );
      continue;
    }
    if (Date.now() >= until) return null;
    await new Promise(done => setTimeout(done, RETRY));
  }
  const timer = setInterval(() => {
    void writeFile(file, String(Date.now())).catch(() => undefined);
  }, BEAT);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await rm(file, { force: true });
  };
}
