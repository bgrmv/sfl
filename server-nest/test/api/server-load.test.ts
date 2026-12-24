// The load of the server for the admin (S9.3): the machine now and its history.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ServerHistory, ServerStatus } from '@sfl/schemas';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ServerLoadService } from '../../src/entities/server-load/server-load.service';
import { bearer } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

const MINUTE = 60_000;

describe('API: the load of the server', () => {
  let t: TestApp;
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sfl-load-'));
    t = await createTestApp({ MEDIA_DIR: dir, MEDIA_LIMIT_GB: '2' });
  });
  afterAll(async () => {
    await t.close();
    await rm(dir, { recursive: true, force: true });
  });
  beforeEach(() => t.model('ServerSample').deleteMany({}));

  const get = (path: string) =>
    t
      .api()
      .get(`/rest/server/${path}`)
      .set({ Authorization: bearer(t) });
  const history = async (range = '') =>
    (await get(`history${range && `?range=${range}`}`)).body
      .data as ServerHistory;

  it('tells the disk, the memory and the processor of the machine', async () => {
    const res = await get('status');
    expect(res.status).toBe(200);
    const s = res.body.data as ServerStatus;

    expect(s.disk.used).toBeGreaterThan(0);
    expect(s.disk.used + s.disk.free).toBeLessThanOrEqual(s.disk.total);
    expect(s.memory.used).toBeLessThan(s.memory.total);
    expect(s.cpu.cores).toBeGreaterThan(0);
    expect(s.cpu.used).toBeGreaterThanOrEqual(0);
    expect(s.cpu.used).toBeLessThanOrEqual(100);
    expect(s.cpu.load).toHaveLength(3);
    expect(s.app.memory).toBeGreaterThan(0);
    expect(s.database!.storage).toBeGreaterThan(0);
  });

  it('counts the photos by the records of the album; a file nobody knows is apart', async () => {
    const photo = '0f8fad5b-d9cb-469f-a165-708677289501';
    const video = '1f8fad5b-d9cb-469f-a165-708677289502';
    const stray = '2f8fad5b-d9cb-469f-a165-708677289503';
    await t.model('Media').create([
      { file: `${photo}.webp`, source: 'upload' },
      { file: `${video}.jpg`, kind: 'video', source: 'youtube' },
    ]);
    const files = {
      [`${photo}.webp`]: 1000,
      [`${photo}-320.webp`]: 10,
      [`${photo}-640.webp`]: 20,
      [`${video}.jpg`]: 7,
      [`${video}-320.webp`]: 3,
      [`${stray}.png`]: 70,
      [`avatars/${photo}-64.webp`]: 5,
    };
    for (const [name, size] of Object.entries(files)) {
      await writeFile(join(dir, name), Buffer.alloc(size));
    }

    expect(((await get('status')).body.data as ServerStatus).media).toEqual({
      dir,
      originals: { files: 1, bytes: 1000 },
      copies: { files: 2, bytes: 30 },
      videos: { files: 2, bytes: 10 },
      unknown: { files: 1, bytes: 70 },
      avatars: { files: 1, bytes: 5 },
      limit: 2 * 1024 ** 3,
    });
  });

  it('a sample becomes a point of the history', async () => {
    await t.app.get(ServerLoadService).sample();

    const { points, step } = await history('hour');
    expect(step).toBe(1);
    expect(points).toHaveLength(1);
    expect(points[0].diskWrite).toBeGreaterThanOrEqual(0);
    expect(points[0].netIn).toBeGreaterThanOrEqual(0);
    for (const key of ['cpu', 'memory', 'disk'] as const) {
      expect(points[0][key]).toBeGreaterThanOrEqual(0);
      expect(points[0][key]).toBeLessThanOrEqual(100);
    }
  });

  it('a point is the highest of its interval; the range cuts the old ones', async () => {
    const hour = Math.floor(Date.now() / (60 * MINUTE)) * 60 * MINUTE;
    const at = (ago: number) => new Date(hour - ago * MINUTE);
    const io = { netIn: 1, netOut: 2, diskRead: 3, diskWrite: 4 };
    await t.model('ServerSample').insertMany([
      { at: at(120), cpu: 10, memory: 50, disk: 20, ...io },
      { at: at(110), cpu: 90, memory: 40, disk: 21, ...io },
      { at: at(3 * 24 * 60), cpu: 5, memory: 5, disk: 5, ...io },
    ]);

    expect((await history()).points.map(p => p.cpu)).toEqual([10, 90]);
    expect((await history('week')).points).toEqual([
      expect.objectContaining({ cpu: 5 }),
      { at: at(120).toISOString(), cpu: 90, memory: 50, disk: 21, ...io },
    ]);
  });

  it('an unknown range is a 400', async () => {
    expect((await get('history?range=year')).status).toBe(400);
  });
});

describe('API: the load of the server with SERVER_DISK_GB', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({ SERVER_DISK_GB: '1' });
  });
  afterAll(() => t.close());

  it('counts on the named disk, not on the virtual one; what is taken stays real', async () => {
    const res = await t
      .api()
      .get('/rest/server/status')
      .set({ Authorization: bearer(t) });
    const { disk } = res.body.data as ServerStatus;
    expect(disk.total).toBe(1024 ** 3);
    expect(disk.free).toBe(Math.max(0, disk.total - disk.used));
  });
});
