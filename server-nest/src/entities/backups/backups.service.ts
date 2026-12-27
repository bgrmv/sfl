import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { dumpDate, dumpName, dumpsOf, dumpsToRemove } from './backup-files';
import { MongoDumper } from './mongo-dumper';

const HOUR = 60 * 60 * 1000;
const PARTIAL = '.partial';

/** Dumps of the database by schedule (S6.10): at the start of the server and then every few days. */
@Injectable()
export class BackupsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BackupsService.name);
  private readonly dir: string;
  private readonly db: string;
  private readonly keep: number;
  private running = false;

  constructor(
    private readonly config: ConfigService,
    private readonly scheduler: SchedulerRegistry,
    private readonly dumper: MongoDumper,
  ) {
    this.dir = resolve(config.getOrThrow<string>('BACKUP_DIR'));
    this.db = config.getOrThrow<string>('DATABASE_DB');
    this.keep = config.getOrThrow<number>('BACKUP_KEEP');
  }

  onApplicationBootstrap() {
    if (!this.config.getOrThrow<boolean>('BACKUP_ENABLED')) return;
    const every =
      this.config.getOrThrow<number>('BACKUP_EVERY_DAYS') * 24 * HOUR;
    const timer = setInterval(() => void this.run(), every);
    timer.unref();
    // The registry clears it when the app closes
    this.scheduler.addInterval('database-dump', timer);
    // Not awaited: the site does not wait for the dump
    void this.run(
      this.config.getOrThrow<number>('BACKUP_START_GAP_HOURS') * HOUR,
    );
  }

  /** When the newest dump was made; null: there is none. */
  async lastDump(): Promise<Date | null> {
    const names = await readdir(this.dir).catch(error => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    return dumpsOf(this.db, names)[0]?.at ?? null;
  }

  /** Never throws: a failed dump is a line in the log. `gap`: skip when the last dump is younger. */
  async run(gap = 0): Promise<void> {
    if (this.running) {
      this.logger.warn(
        'The previous dump is still running, this one is skipped',
      );
      return;
    }
    this.running = true;
    try {
      await mkdir(this.dir, { recursive: true, mode: 0o700 });
      const [last] = dumpsOf(this.db, await readdir(this.dir));
      if (last && Date.now() - last.at.getTime() < gap) {
        this.logger.log(`No dump at the start: ${last.name} is fresh`);
        return;
      }
      await this.dump();
    } catch (error) {
      this.logger.error(
        `The dump failed: ${error instanceof Error ? error.message : error}`,
      );
    } finally {
      this.running = false;
    }
  }

  private async dump() {
    const started = Date.now();
    const name = dumpName(this.db, new Date(started));
    const file = join(this.dir, name);
    // A server stopped in the middle leaves a half of a dump
    await this.remove(
      (await readdir(this.dir)).filter(
        other =>
          other.endsWith(PARTIAL) &&
          dumpDate(this.db, other.slice(0, -PARTIAL.length)),
      ),
    );
    try {
      await this.dumper.dump(file + PARTIAL);
      // Only a whole dump gets the name that the rotation counts
      await rename(file + PARTIAL, file);
    } catch (error) {
      await rm(file + PARTIAL, { force: true });
      throw error;
    }

    const old = dumpsToRemove(this.db, await readdir(this.dir), this.keep);
    await this.remove(old);
    const { size } = await stat(file);
    this.logger.log(
      `Dump ${name}: ${Math.ceil(size / 1024)} KB in ${Math.round((Date.now() - started) / 1000)} s, old dumps removed: ${old.length}`,
    );
  }

  private async remove(names: string[]) {
    for (const name of names) await rm(join(this.dir, name), { force: true });
  }
}
