import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { BackupDump, BackupReason, BackupStatus } from '@sfl/schemas';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rename, rm, stat, statfs } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';

import { AgeEncryptor } from './age-encryptor';
import {
  dumpName,
  PARTIAL,
  plainDumps,
  readDumps,
  removeDump,
  removePartials,
  writeManifest,
} from './backup-files';
import { acquireLock, isLocked } from './backup-lock';
import { MongoDumper } from './mongo-dumper';
import { RestoreCheck } from './restore-check';
import { compareCounts, isStale, nextDumpAt, toRemove } from './rules';

export class DumpRunningError extends Error {
  constructor() {
    super('A dump is running already');
  }
}

const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** Dumps of the database: make, check, encrypt, keep (S6.10, S6.12). */
@Injectable()
export class BackupsService {
  private readonly logger = new Logger(BackupsService.name);
  private readonly dir: string;
  private readonly db: string;

  constructor(
    private readonly config: ConfigService,
    private readonly dumper: MongoDumper,
    private readonly encryptor: AgeEncryptor,
    private readonly check: RestoreCheck,
  ) {
    this.dir = resolve(config.getOrThrow<string>('BACKUP_DIR'));
    this.db = config.getOrThrow<string>('DATABASE_DB');
  }

  /** Off: no dump on its own (schedule, deploy, migration); the button works. */
  get enabled(): boolean {
    return this.config.getOrThrow<boolean>('BACKUP_ENABLED');
  }

  /** The manifests, the newest first. */
  dumps(): Promise<BackupDump[]> {
    return readDumps(this.dir, this.db);
  }

  /**
   * Takes the lock and starts; `done` never fails, the manifest tells what went wrong.
   * Throws `DumpRunningError` when another dump holds the lock longer than `wait`.
   */
  async start(reason: BackupReason, { wait = 0 } = {}) {
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    const release = await acquireLock(this.dir, wait);
    if (!release) throw new DumpRunningError();
    const done = this.make(reason).finally(release);
    return { done };
  }

  async create(
    reason: BackupReason,
    options: { wait?: number } = {},
  ): Promise<BackupDump> {
    return (await this.start(reason, options)).done;
  }

  /** The path of a dump of the list; null for any other name: a name never becomes a path. */
  async file(name: string): Promise<{ path: string; size: number } | null> {
    const dump = (await this.dumps()).find(d => d.name === name);
    if (!dump?.size) return null;
    const path = join(this.dir, dump.name);
    const size = await stat(path).then(
      s => s.size,
      () => null,
    );
    return size === null ? null : { path, size };
  }

  async status(): Promise<BackupStatus> {
    const dumps = await this.dumps();
    const verified = dumps.find(d => d.verified);
    const failed = dumps.find(d => d.error);
    // No folder yet: nothing is used and the disk is not known
    const disk = await statfs(this.dir).catch(() => null);
    const now = new Date();
    return {
      enabled: this.enabled,
      running: await isLocked(this.dir),
      nextAt: this.enabled ? nextDumpAt(now).toISOString() : null,
      verifiedAt: verified?.at ?? null,
      stale: isStale(verified ? new Date(verified.at) : null, now),
      lastError: failed ? { at: failed.at, text: failed.error! } : null,
      used: dumps.reduce((sum, dump) => sum + dump.size, 0),
      free: disk ? disk.bavail * disk.bsize : 0,
      dumps,
    };
  }

  /** The dumps of S6.10 are not encrypted: they are, at the first start. */
  async encryptPlain(): Promise<void> {
    const found = await plainDumps(this.dir, this.db);
    if (!found.length) return;
    const release = await acquireLock(this.dir);
    if (!release) return;
    try {
      for (const { name, at } of found) {
        const encrypted = dumpName(this.db, at);
        const file = join(this.dir, encrypted);
        await this.encryptor.encrypt(join(this.dir, name), file + PARTIAL);
        await rename(file + PARTIAL, file);
        await writeManifest(this.dir, {
          name: encrypted,
          at: at.toISOString(),
          reason: 'schedule',
          ...(await fingerprint(file)),
          collections: {},
          verified: false,
        });
        await rm(join(this.dir, name));
        this.logger.log(`Encrypted the old dump ${name}`);
      }
    } finally {
      await release();
    }
  }

  private async make(reason: BackupReason): Promise<BackupDump> {
    const started = Date.now();
    const at = new Date(started);
    const name = dumpName(this.db, at);
    const file = join(this.dir, name);
    const plain = `${file}.plain${PARTIAL}`;
    const dump: BackupDump = {
      name,
      at: at.toISOString(),
      reason,
      size: 0,
      sha256: '',
      collections: {},
      verified: false,
    };
    try {
      await removePartials(this.dir, this.db);
      const before = await this.check.count();
      await this.dumper.dump(plain);
      const after = await this.check.count();
      dump.collections = after;
      // A dump that did not pass the check is kept: it may be all there is
      try {
        const restored = await this.check.restore(plain);
        dump.collections = restored;
        const problems = compareCounts(before, after, restored);
        if (problems.length) dump.error = problems.join('; ');
        else dump.verified = true;
      } catch (error) {
        dump.error = `The restore check did not run: ${message(error)}`;
      }
      await this.encryptor.encrypt(plain, file + PARTIAL);
      await rename(file + PARTIAL, file);
      Object.assign(dump, await fingerprint(file));
    } catch (error) {
      dump.verified = false;
      dump.error = message(error);
    } finally {
      await rm(plain, { force: true });
      await rm(file + PARTIAL, { force: true });
    }

    try {
      await writeManifest(this.dir, dump);
      await this.rotate();
    } catch (error) {
      dump.verified = false;
      dump.error = message(error);
    }

    if (dump.error) {
      this.logger.error(`The dump failed: ${dump.error}`);
    } else {
      this.logger.log(
        `Dump ${name} (${reason}): ${Math.ceil(dump.size / 1024)} KB in ${Math.round((Date.now() - started) / 1000)} s, checked`,
      );
    }
    return dump;
  }

  private async rotate() {
    const old = toRemove(
      (await this.dumps()).map(dump => ({ ...dump, at: new Date(dump.at) })),
      {
        schedule: this.config.getOrThrow<number>('BACKUP_KEEP_SCHEDULED'),
        other: this.config.getOrThrow<number>('BACKUP_KEEP_OTHER'),
      },
    );
    for (const name of old) await removeDump(this.dir, name);
  }
}

async function fingerprint(file: string) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(file), hash);
  return { size: (await stat(file)).size, sha256: hash.digest('hex') };
}
