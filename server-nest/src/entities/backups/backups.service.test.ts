import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';

import { BackupsService } from './backups.service';
import { MongoDumper } from './mongo-dumper';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-25T12:00:00Z');

describe('dumps by schedule (S6.10)', () => {
  let dir: string;
  let module: TestingModule | undefined;
  let log: ReturnType<typeof vi.spyOn>;
  let error: ReturnType<typeof vi.spyOn>;
  const dump = vi.fn<(file: string) => Promise<void>>();

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sfl-backups-'));
    // Only the clock and the interval: the files are real
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(NOW);
    dump.mockReset().mockImplementation(file => writeFile(file, 'dump'));
    log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });
  afterEach(async () => {
    await module?.close();
    module = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  });

  const start = async (env: Record<string, unknown> = {}) => {
    module = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [
        BackupsService,
        { provide: MongoDumper, useValue: { dump } },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            BACKUP_ENABLED: true,
            BACKUP_DIR: dir,
            BACKUP_EVERY_DAYS: 7,
            BACKUP_KEEP: 8,
            BACKUP_START_GAP_HOURS: 24,
            DATABASE_DB: 'sfl',
            ...env,
          }),
        },
      ],
    }).compile();
    await module.init();
    return module.get(BackupsService);
  };
  const files = async () => (await readdir(dir)).sort();
  const logged = (count = 1) =>
    vi.waitFor(() =>
      // Nest writes its own lines with the same logger
      expect(
        log.mock.calls.filter(([text]) =>
          /^(Dump|No dump) /.test(String(text)),
        ),
      ).toHaveLength(count),
    );

  it('does nothing while it is off', async () => {
    await start({ BACKUP_ENABLED: false });
    await vi.advanceTimersByTimeAsync(30 * DAY);
    expect(dump).not.toHaveBeenCalled();
    expect(await files()).toEqual([]);
  });

  it('makes a dump at the start and then every 7 days', async () => {
    await start();
    await logged();
    expect(await files()).toEqual(['sfl-2026-12-25-120000.archive.gz']);

    await vi.advanceTimersByTimeAsync(7 * DAY - 1000);
    expect(dump).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    await logged(2);
    expect(await files()).toEqual([
      'sfl-2026-12-25-120000.archive.gz',
      'sfl-2027-01-01-120000.archive.gz',
    ]);
  });

  it('takes the interval from the configuration', async () => {
    await start({ BACKUP_EVERY_DAYS: 1 });
    await logged();
    await vi.advanceTimersByTimeAsync(DAY);
    await logged(2);
    expect(dump).toHaveBeenCalledTimes(2);
  });

  it('does not wait for the dump to start the server', async () => {
    dump.mockReturnValue(new Promise(() => undefined));
    await expect(start()).resolves.toBeDefined();
    await vi.waitFor(() => expect(dump).toHaveBeenCalledTimes(1));
  });

  it('skips the dump at the start when there is a fresh one: restarts do not push the old dumps out', async () => {
    await writeFile(join(dir, 'sfl-2026-12-25-000000.archive.gz'), 'fresh');
    await start();
    await logged();
    expect(dump).not.toHaveBeenCalled();
    // The schedule goes on
    await vi.advanceTimersByTimeAsync(7 * DAY);
    await logged(2);
    expect(dump).toHaveBeenCalledTimes(1);
  });

  it('makes a dump at every start when the gap is 0', async () => {
    await writeFile(join(dir, 'sfl-2026-12-25-115959.archive.gz'), 'fresh');
    await start({ BACKUP_START_GAP_HOURS: 0 });
    await logged();
    expect(dump).toHaveBeenCalledTimes(1);
  });

  it('keeps the last dumps only', async () => {
    for (const day of ['01', '08', '15'])
      await writeFile(join(dir, `sfl-2026-12-${day}-000000.archive.gz`), 'old');
    await writeFile(join(dir, 'notes.txt'), 'mine');
    await start({ BACKUP_KEEP: 2 });
    await logged();
    expect(await files()).toEqual([
      'notes.txt',
      'sfl-2026-12-15-000000.archive.gz',
      'sfl-2026-12-25-120000.archive.gz',
    ]);
  });

  it('does not run twice at the same time', async () => {
    let finish = () => undefined as void;
    dump.mockImplementation(
      file =>
        new Promise(done => {
          finish = () => void writeFile(file, 'dump').then(done);
        }),
    );
    const service = await start();
    await vi.waitFor(() => expect(dump).toHaveBeenCalledTimes(1));
    await service.run();
    expect(dump).toHaveBeenCalledTimes(1);

    finish();
    await vi.waitFor(async () =>
      expect(await files()).toEqual(['sfl-2026-12-25-120000.archive.gz']),
    );
  });

  it('writes a failure to the log, keeps the old dumps and tries again next time', async () => {
    await writeFile(join(dir, 'sfl-2026-12-01-000000.archive.gz'), 'old');
    dump.mockImplementationOnce(async file => {
      await writeFile(file, 'half');
      throw new Error('mongodump exited with code 1');
    });
    await start({ BACKUP_KEEP: 1 });
    await vi.waitFor(() => expect(error).toHaveBeenCalledTimes(1));
    expect(String(error.mock.calls[0][0])).toContain('exited with code 1');
    expect(await files()).toEqual(['sfl-2026-12-01-000000.archive.gz']);

    await vi.advanceTimersByTimeAsync(7 * DAY);
    await logged();
    expect(await files()).toEqual(['sfl-2027-01-01-120000.archive.gz']);
  });

  it('removes the half of a dump left by a server that was stopped', async () => {
    await writeFile(
      join(dir, 'sfl-2026-12-20-000000.archive.gz.partial'),
      'half',
    );
    await start();
    await logged();
    expect(await files()).toEqual(['sfl-2026-12-25-120000.archive.gz']);
  });

  it('a folder that cannot be made is an error in the log, not a crash', async () => {
    await writeFile(join(dir, 'file'), '');
    await start({ BACKUP_DIR: join(dir, 'file', 'inside') });
    await vi.waitFor(() => expect(error).toHaveBeenCalledTimes(1));
    expect(dump).not.toHaveBeenCalled();
  });

  it('knows when the last dump was made, or that there is none (S13.18)', async () => {
    const service = await start({ BACKUP_ENABLED: false });
    expect(await service.lastDump()).toBeNull();
    for (const day of ['08', '15'])
      await writeFile(join(dir, `sfl-2026-12-${day}-000000.archive.gz`), 'old');
    expect(await service.lastDump()).toEqual(new Date('2026-12-15T00:00:00Z'));
  });

  it('a folder that is not there yet holds no dump (S13.18)', async () => {
    const service = await start({
      BACKUP_ENABLED: false,
      BACKUP_DIR: join(dir, 'none'),
    });
    expect(await service.lastDump()).toBeNull();
  });
});
