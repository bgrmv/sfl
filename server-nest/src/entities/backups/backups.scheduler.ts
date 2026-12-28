import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { BackupsService } from './backups.service';
import { nextDumpAt } from './rules';

const HOUR = 60 * 60_000;
/** A dump that is running is waited for: the schedule does not lose its day. */
const WAIT = 10 * 60_000;

/** Every day at 05:00 in Riga, and at the start when the server missed it (S6.12). */
@Injectable()
export class BackupsScheduler
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(BackupsScheduler.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly config: ConfigService,
    private readonly backups: BackupsService,
  ) {}

  onApplicationBootstrap() {
    if (!this.backups.enabled) return;
    this.plan();
    // Not awaited: the site does not wait for the dump
    void this.atStart();
  }

  onModuleDestroy() {
    clearTimeout(this.timer);
  }

  private plan() {
    const now = new Date();
    this.timer = setTimeout(
      () => {
        this.plan();
        void this.run();
      },
      // A timer may fire a moment early: the minute keeps the same 05:00 from being planned twice
      nextDumpAt(new Date(now.getTime() + 60_000)).getTime() - now.getTime(),
    );
    this.timer.unref();
  }

  private async atStart() {
    const gap = this.config.getOrThrow<number>('BACKUP_START_GAP_HOURS') * HOUR;
    await this.attempt(() => this.backups.encryptPlain());
    await this.attempt(async () => {
      const last = (await this.backups.dumps()).find(dump => dump.size);
      if (last && Date.now() - Date.parse(last.at) < gap) {
        this.logger.log(`No dump at the start: ${last.name} is fresh`);
        return;
      }
      await this.backups.create('schedule', { wait: WAIT });
    });
  }

  private run() {
    return this.attempt(async () => {
      await this.backups.create('schedule', { wait: WAIT });
    });
  }

  /** A failed dump never stops the server. */
  private async attempt(step: () => Promise<void>) {
    try {
      await step();
    } catch (error) {
      this.logger.error(
        `The dump failed: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
}
