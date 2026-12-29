import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { DISK_SAFE_SHARE, diskShare } from '@sfl/domain';
import { Model } from 'mongoose';

import { BackupsService } from '../backups/backups.service';
import { isStale } from '../backups/rules';
import { ServerLoadService } from '../server-load/server-load.service';
import { Alert } from './alert.schema';
import { Telegram } from './telegram';

const HOUR = 60 * 60_000;
/** The first dump after a start needs time to be made. */
const FIRST_CHECK = 10 * 60_000;
/** The disk is fine again below this share: at the very edge messages would go back and forth. */
const DISK_CALM_SHARE = 0.75;

const HELP =
  'Что делать: https://github.com/bgrmv/sfl/blob/main/docs/runbooks/alerts.md';

const dateText = (at: Date) =>
  at.toLocaleDateString('ru', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

/**
 * What only the server itself can see: its disk and the dumps of the database (S13.18).
 * A server that is down cannot tell so: the site is watched from outside (docs/runbooks/alerts.md).
 */
@Injectable()
export class AlertsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AlertsService.name);
  private readonly backups: boolean;
  private timer?: NodeJS.Timeout;

  constructor(
    @InjectModel(Alert.name) private readonly alerts: Model<Alert>,
    private readonly telegram: Telegram,
    private readonly load: ServerLoadService,
    private readonly dumps: BackupsService,
    config: ConfigService,
  ) {
    this.backups = config.getOrThrow<boolean>('BACKUP_ENABLED');
  }

  onApplicationBootstrap() {
    if (this.telegram.on) this.plan(FIRST_CHECK);
  }

  onModuleDestroy() {
    clearTimeout(this.timer);
  }

  private plan(delay: number) {
    this.timer = setTimeout(() => {
      this.plan(HOUR);
      void this.check();
    }, delay);
    this.timer.unref();
  }

  /** Never throws: what failed is tried again by the next check. */
  async check(): Promise<void> {
    await this.attempt(() => this.greet());
    await this.attempt(() => this.checkDisk());
    if (this.backups) await this.attempt(() => this.checkDump());
  }

  private async attempt(step: () => Promise<void>) {
    try {
      await step();
    } catch (error) {
      this.logger.warn(
        `An alert is not checked or not sent: ${error instanceof Error ? error.message : error}`,
      );
    }
  }

  /** Once: the owner sees that the bot and the chat are right without waiting for a trouble. */
  private greet() {
    return this.raise(
      'connected',
      'Тревога подключена. Сюда придёт сообщение, если на сервере кончается место или нет свежей копии базы.',
    );
  }

  private async checkDisk() {
    const share = diskShare(await this.load.disk());
    if (share > DISK_SAFE_SHARE) {
      await this.raise(
        'disk',
        `Диск сервера заполнен на ${Math.ceil(share * 100)} %. Если место кончится, не пройдут выкат и копия базы.\n${HELP}`,
      );
    } else if (share <= DISK_CALM_SHARE) {
      await this.settle(
        'disk',
        `Место на диске есть: занято ${Math.round(share * 100)} %.`,
      );
    }
  }

  /** A checked dump of the last 26 hours, and nothing failed after it (S6.12). */
  private async checkDump() {
    const dumps = await this.dumps.dumps();
    const [last] = dumps;
    const checked = dumps.find(dump => dump.verified);
    const at = checked ? new Date(checked.at) : null;
    if (!last?.error && !isStale(at, new Date())) {
      await this.settle('dump', 'Копия базы снова свежая и проверенная.');
      return;
    }
    const trouble = last?.error
      ? 'Копия базы не сделана или не прошла проверку'
      : 'Копия базы не сделана вовремя';
    await this.raise(
      'dump',
      `${trouble}: ${at ? `последняя проверенная от ${dateText(at)}` : 'проверенной на сервере нет'}.\n${HELP}`,
    );
  }

  /** The message goes first: one that did not go out is not written down as sent. */
  private async raise(id: string, text: string) {
    if (await this.alerts.exists({ _id: id })) return;
    await this.telegram.send(text);
    await this.alerts.create({ _id: id, since: new Date() });
  }

  private async settle(id: string, text: string) {
    if (!(await this.alerts.exists({ _id: id }))) return;
    await this.telegram.send(text);
    await this.alerts.deleteOne({ _id: id });
  }
}
