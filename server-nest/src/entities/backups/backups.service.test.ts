import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';

import { AgeEncryptor } from './age-encryptor';
import { writeManifest } from './backup-files';
import { BackupsScheduler } from './backups.scheduler';
import { BackupsService, DumpRunningError } from './backups.service';
import { MongoDumper } from './mongo-dumper';
import { RestoreCheck } from './restore-check';

const HOUR = 60 * 60 * 1000;
// 12:00 in Riga, the next 05:00 is at 03:00 UTC
const NOW = new Date('2026-12-28T10:00:00Z');
const NAME = 'sfl-2026-12-28-100000.archive.gz.age';
const manifestOf = (day: string, extra: object = {}) => ({
  name: `sfl-2026-12-${day}-000000.archive.gz.age`,
  at: `2026-12-${day}T00:00:00.000Z`,
  reason: 'schedule' as const,
  size: 3,
  sha256: 'x',
  collections: {},
  verified: true,
  ...extra,
});

describe('dumps (S6.10, S6.12)', () => {
  let dir: string;
  let module: TestingModule | undefined;
  const dump = vi.fn<(file: string) => Promise<void>>();
  const encrypt = vi.fn<(plain: string, file: string) => Promise<void>>();
  const count = vi.fn<() => Promise<Record<string, number>>>();
  const restore = vi.fn<(file: string) => Promise<Record<string, number>>>();

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sfl-backups-'));
    // Only the clock and the timers: the files are real
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW);
    dump.mockReset().mockImplementation(file => writeFile(file, 'plain'));
    encrypt
      .mockReset()
      .mockImplementation(async (plain, file) =>
        writeFile(file, `age:${await readFile(plain, 'utf8')}`),
      );
    count.mockReset().mockResolvedValue({ games: 2 });
    restore.mockReset().mockResolvedValue({ games: 2 });
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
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
      providers: [
        BackupsService,
        BackupsScheduler,
        { provide: MongoDumper, useValue: { dump } },
        { provide: AgeEncryptor, useValue: { encrypt } },
        { provide: RestoreCheck, useValue: { count, restore } },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            BACKUP_ENABLED: true,
            BACKUP_DIR: dir,
            BACKUP_KEEP_SCHEDULED: 35,
            BACKUP_KEEP_OTHER: 15,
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
  const off = () => start({ BACKUP_ENABLED: false });
  const names = async () =>
    (await readdir(dir)).filter(name => name.endsWith('.age')).sort();
  const made = (count: number) =>
    vi.waitFor(async () => expect(await names()).toHaveLength(count));
  const idle = () =>
    vi.waitFor(async () =>
      expect(await readdir(dir)).not.toContain('dump.lock'),
    );

  it('keeps the encrypted archive and a manifest, and no plain file', async () => {
    const service = await off();
    const result = await service.create('manual');

    expect(result).toMatchObject({
      name: NAME,
      reason: 'manual',
      verified: true,
      collections: { games: 2 },
      size: 'age:plain'.length,
    });
    expect(result.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect((await readdir(dir)).sort()).toEqual([NAME, `${NAME}.json`]);
    expect(await service.dumps()).toEqual([result]);
  });

  it('a copy with other counts is kept, not verified', async () => {
    restore.mockResolvedValue({ games: 1 });
    const result = await (await off()).create('manual');
    expect(result.verified).toBe(false);
    expect(result.error).toBe('games: 1 restored, 2 in the database');
    expect(await names()).toEqual([NAME]);
  });

  it('without the database of the check the dump is kept, not verified', async () => {
    restore.mockRejectedValue(new Error('connect ECONNREFUSED'));
    const result = await (await off()).create('manual');
    expect(result.verified).toBe(false);
    expect(result.error).toContain('ECONNREFUSED');
    expect(await names()).toEqual([NAME]);
  });

  it.each([
    ['mongodump', dump],
    ['age', encrypt],
  ] as const)(
    'a failure of %s leaves only the manifest that tells it',
    async (program, step) => {
      step.mockRejectedValue(new Error(`${program} exited with code 1`));
      const service = await off();
      const result = await service.create('manual');

      expect(result).toMatchObject({ verified: false, size: 0 });
      expect(result.error).toContain(program);
      expect(await readdir(dir)).toEqual([`${NAME}.json`]);
      expect(await service.file(NAME)).toBeNull();
    },
  );

  it('does not run twice at the same time', async () => {
    let finish = () => undefined as void;
    dump.mockImplementation(
      file =>
        new Promise(done => {
          finish = () => void writeFile(file, 'plain').then(done);
        }),
    );
    const service = await off();
    const { done } = await service.start('manual');
    await expect(service.start('manual')).rejects.toBeInstanceOf(
      DumpRunningError,
    );
    expect((await service.status()).running).toBe(true);

    await vi.waitFor(() => expect(dump).toHaveBeenCalledTimes(1));
    finish();
    await done;
    expect((await service.status()).running).toBe(false);
  });

  it('gives a file of the list only, a name never becomes a path', async () => {
    const service = await off();
    await service.create('manual');
    expect(await service.file(NAME)).toMatchObject({ size: 9 });
    for (const name of ['../x', `${NAME}.json`, 'dump.lock']) {
      expect(await service.file(name)).toBeNull();
    }
  });

  it('removes what is over the limits, with the manifests', async () => {
    for (const day of ['01', '02', '03']) {
      const manifest = manifestOf(day);
      await writeFile(join(dir, manifest.name), 'old');
      await writeManifest(dir, manifest);
    }
    await (
      await start({ BACKUP_ENABLED: false, BACKUP_KEEP_SCHEDULED: 2 })
    ).create('schedule');
    expect(await names()).toEqual([
      'sfl-2026-12-03-000000.archive.gz.age',
      NAME,
    ]);
    expect(await readdir(dir)).toHaveLength(4);
  });

  it('tells the state', async () => {
    const failed = manifestOf('27', { verified: false, error: 'no', size: 0 });
    await writeManifest(dir, manifestOf('26'));
    await writeManifest(dir, failed);

    const status = await (await off()).status();

    expect(status).toMatchObject({
      enabled: false,
      running: false,
      nextAt: null,
      verifiedAt: '2026-12-26T00:00:00.000Z',
      stale: true,
      lastError: { at: failed.at, text: 'no' },
      used: 3,
    });
    expect(status.free).toBeGreaterThan(0);
    expect(status.dumps.map(d => d.name)).toEqual([
      failed.name,
      manifestOf('26').name,
    ]);
  });

  describe('the schedule', () => {
    it('does nothing while it is off', async () => {
      await off();
      await vi.advanceTimersByTimeAsync(72 * HOUR);
      expect(dump).not.toHaveBeenCalled();
    });

    it('makes a dump at the start and then at 05:00 in Riga', async () => {
      const service = await start();
      await made(1);
      await idle();
      expect((await service.status()).nextAt).toBe('2026-12-29T03:00:00.000Z');

      await vi.advanceTimersByTimeAsync(17 * HOUR - 1000);
      expect(dump).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1000);
      await made(2);
      await idle();
      expect((await service.dumps())[0]).toMatchObject({
        reason: 'schedule',
        at: expect.stringMatching(/^2026-12-29T03:00:0/),
      });

      await vi.advanceTimersByTimeAsync(24 * HOUR);
      await made(3);
    });

    it('skips the dump at the start when the last one is under 24 hours old', async () => {
      await writeFile(join(dir, manifestOf('28').name), 'old');
      await writeManifest(dir, manifestOf('28'));
      await start();
      await vi.waitFor(() =>
        expect(Logger.prototype.log).toHaveBeenCalledWith(
          expect.stringContaining('No dump at the start'),
        ),
      );
      expect(dump).not.toHaveBeenCalled();
    });

    it('a dump that failed does not count as fresh', async () => {
      await writeManifest(
        dir,
        manifestOf('28', { size: 0, verified: false, error: 'no' }),
      );
      await start();
      await vi.waitFor(() => expect(dump).toHaveBeenCalledTimes(1));
    });

    it('encrypts the dumps made before the encryption', async () => {
      await writeFile(join(dir, 'sfl-2026-12-28-090000.archive.gz'), 'old');
      const service = await start();
      await vi.waitFor(async () =>
        expect(await service.dumps()).toHaveLength(1),
      );
      await vi.waitFor(async () =>
        expect((await readdir(dir)).sort()).toEqual([
          'sfl-2026-12-28-090000.archive.gz.age',
          'sfl-2026-12-28-090000.archive.gz.age.json',
        ]),
      );
      expect((await service.dumps())[0].verified).toBe(false);
    });

    it('a folder that cannot be made is an error in the log, not a crash', async () => {
      await writeFile(join(dir, 'file'), '');
      await start({ BACKUP_DIR: join(dir, 'file', 'inside') });
      await vi.waitFor(() => expect(Logger.prototype.error).toHaveBeenCalled());
      expect(dump).not.toHaveBeenCalled();
    });
  });
});
