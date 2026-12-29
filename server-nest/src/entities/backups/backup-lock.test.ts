import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { acquireLock, isLocked } from './backup-lock';

describe('one dump at a time (S6.12)', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sfl-lock-'));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('a second one is refused until the first releases', async () => {
    const release = await acquireLock(dir);
    expect(release).not.toBeNull();
    expect(await isLocked(dir)).toBe(true);
    expect(await acquireLock(dir)).toBeNull();

    await release!();
    expect(await isLocked(dir)).toBe(false);
    await (await acquireLock(dir))!();
  });

  it('can wait for the first one', async () => {
    const release = await acquireLock(dir);
    setTimeout(() => void release!(), 100);
    const second = await acquireLock(dir, 10_000);
    expect(second).not.toBeNull();
    await second!();
  });

  it('takes over the lock of a killed process', async () => {
    await writeFile(join(dir, 'dump.lock'), String(Date.now() - 10 * 60_000));
    expect(await isLocked(dir)).toBe(false);
    await (await acquireLock(dir))!();
  });
});
