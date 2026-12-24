import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { diskShare } from '@sfl/domain';
import type { ServerHistory, ServerRange, ServerStatus } from '@sfl/schemas';
import { readdir, stat, statfs } from 'node:fs/promises';
import { cpus, freemem, loadavg, totalmem, uptime } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { Model } from 'mongoose';

import { ImagesService } from 'src/shared/images/images.service';
import { Media } from '../media/media.schema';
import { cpuTime, cpuUsed } from './cpu-meter';
import { ioBytes, ioRate } from './io-meter';
import { ServerSample } from './server-sample.schema';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Long enough to be a load, short enough to wait for. */
const CPU_MOMENT = 300;
/** How many files are asked at once: more would hold up the photos of visitors. */
const STAT_BATCH = 64;

/** The interval of a point in minutes: at most some 170 points in every range. */
const RANGES: Record<ServerRange, { days: number; step: number }> = {
  hour: { days: 1 / 24, step: 1 },
  day: { days: 1, step: 10 },
  week: { days: 7, step: 60 },
  month: { days: 30, step: 360 },
};

/** `<id>.jpg` is an original, `<id>-640.webp` a copy; the id itself has digits and dashes. */
const ALBUM_FILE = /^([0-9a-f-]{36})(-\d+)?\.\w+$/;

interface StoredFile {
  name: string;
  bytes: number;
}

const share = (part: number, all: number) => (all ? (part / all) * 100 : 0);
const rounded = (value: number) => Math.round(value * 10) / 10;

/**
 * The load of the machine (S9.3). The hoster has no API, but a container sees the memory, the
 * processor and the disk of the whole machine, so the site measures them itself.
 */
@Injectable()
export class ServerLoadService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ServerLoadService.name);
  private readonly every: number;
  private readonly limit: number;
  /** The disk to count on, in bytes; 0: the real one. */
  private readonly diskCap: number;
  private timer?: NodeJS.Timeout;
  private last = { at: Date.now(), cpu: cpuTime() };
  private lastIo = ioBytes();

  constructor(
    @InjectModel(ServerSample.name)
    private readonly samples: Model<ServerSample>,
    @InjectModel(Media.name) private readonly album: Model<Media>,
    private readonly images: ImagesService,
    config: ConfigService,
  ) {
    this.every = config.getOrThrow<number>('SERVER_SAMPLE_MIN') * MINUTE;
    this.diskCap = config.getOrThrow<number>('SERVER_DISK_GB') * 1024 ** 3;
    this.limit = config.getOrThrow<number>('MEDIA_LIMIT_GB') * 1024 ** 3;
  }

  onModuleInit() {
    if (!this.every) return;
    this.timer = setInterval(() => {
      // The site works without its graphs: a failure is only a gap in them
      this.sample().catch(error =>
        this.logger.warn(`The load is not written down: ${error}`),
      );
    }, this.every);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async sample(): Promise<void> {
    const before = this.last;
    const now = (this.last = { at: Date.now(), cpu: cpuTime() });
    const ioBefore = this.lastIo;
    this.lastIo = ioBytes();
    const disk = await this.disk();
    await this.samples.create({
      at: new Date(now.at),
      cpu: rounded(cpuUsed(before.cpu, now.cpu)),
      memory: rounded(share(totalmem() - freemem(), totalmem())),
      disk: rounded(diskShare(disk) * 100),
      ...ioRate(await ioBefore, await this.lastIo, (now.at - before.at) / 1000),
    });
  }

  async status(): Promise<ServerStatus> {
    const from = cpuTime();
    const [disk, media, database] = await Promise.all([
      this.disk(),
      this.media(),
      this.database(),
      wait(CPU_MOMENT),
    ]);
    const limit = process.constrainedMemory();
    return {
      at: new Date().toISOString(),
      uptime: Math.round(uptime()),
      cpu: {
        cores: cpus().length,
        used: rounded(cpuUsed(from, cpuTime())),
        load: loadavg().map(value => Math.round(value * 100) / 100),
      },
      memory: { total: totalmem(), used: totalmem() - freemem() },
      app: {
        memory: process.memoryUsage.rss(),
        // Without a limit Node answers 0 or a number larger than the machine
        limit: limit && limit < totalmem() ? limit : null,
        uptime: Math.round(process.uptime()),
      },
      disk,
      media: { ...media, limit: this.limit },
      database,
    };
  }

  async history(range: ServerRange): Promise<ServerHistory> {
    const { days, step } = RANGES[range];
    const rows = await this.samples
      .aggregate<Omit<ServerHistory['points'][number], 'at'> & { _id: Date }>([
        { $match: { at: { $gte: new Date(Date.now() - days * DAY) } } },
        {
          $group: {
            _id: { $dateTrunc: { date: '$at', unit: 'minute', binSize: step } },
            cpu: { $max: '$cpu' },
            memory: { $max: '$memory' },
            disk: { $max: '$disk' },
            netIn: { $max: '$netIn' },
            netOut: { $max: '$netOut' },
            diskRead: { $max: '$diskRead' },
            diskWrite: { $max: '$diskWrite' },
          },
        },
        { $sort: { _id: 1 } },
      ])
      .exec();
    return {
      // Samples rarer than the interval are not gaps
      step: Math.max(step, this.every / MINUTE),
      points: rows.map(({ _id, ...point }) => ({
        at: _id.toISOString(),
        ...point,
      })),
    };
  }

  private async disk(): Promise<ServerStatus['disk']> {
    const { bsize, blocks, bfree, bavail } = await statfs(this.images.dir);
    const total = blocks * bsize;
    const used = (blocks - bfree) * bsize;
    const free = bavail * bsize;
    if (!this.diskCap) return { total, used, free };
    return {
      total: Math.min(total, this.diskCap),
      used,
      free: Math.min(free, Math.max(0, this.diskCap - used)),
    };
  }

  /** By the records of the album: a file nobody knows is not a photo and spoils no mean. */
  private async media() {
    const records = await this.album
      .find()
      .select('file source')
      .lean<Pick<Media, 'file' | 'source'>[]>()
      .exec();
    const sources = new Map(
      records.map(({ file, source }) => [file.replace(/\.\w+$/, ''), source]),
    );
    const kinds = {
      originals: [] as StoredFile[],
      copies: [] as StoredFile[],
      videos: [] as StoredFile[],
      unknown: [] as StoredFile[],
    };
    for (const file of await this.filesOf(this.images.dir)) {
      const [, base = '', size] = ALBUM_FILE.exec(file.name) ?? [];
      const source = sources.get(base);
      if (!source) kinds.unknown.push(file);
      else if (source === 'youtube') kinds.videos.push(file);
      else if (size) kinds.copies.push(file);
      else kinds.originals.push(file);
    }
    return {
      dir: this.images.dir,
      originals: sum(kinds.originals),
      copies: sum(kinds.copies),
      videos: sum(kinds.videos),
      unknown: sum(kinds.unknown),
      avatars: sum(await this.filesOf(join(this.images.dir, 'avatars'))),
    };
  }

  private async filesOf(dir: string) {
    const names = (await readdir(dir, { withFileTypes: true }))
      .filter(entry => entry.isFile())
      .map(entry => entry.name);
    const files: StoredFile[] = [];
    for (let i = 0; i < names.length; i += STAT_BATCH) {
      files.push(
        ...(await Promise.all(
          names.slice(i, i + STAT_BATCH).map(async name => ({
            name,
            // A photo may be deleted between the list and this line
            bytes: await stat(join(dir, name)).then(
              info => info.size,
              () => 0,
            ),
          })),
        )),
      );
    }
    return files;
  }

  private async database(): Promise<ServerStatus['database']> {
    try {
      const stats = await this.samples.db.db!.stats();
      return { storage: stats.storageSize, indexes: stats.indexSize };
    } catch (error) {
      this.logger.warn(`The size of the database is unknown: ${error}`);
      return null;
    }
  }
}

const sum = (files: readonly { bytes: number }[]) => ({
  files: files.length,
  bytes: files.reduce((all, file) => all + file.bytes, 0),
});
