import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { vi } from 'vitest';

import { BackupsService } from '../backups/backups.service';
import { ServerLoadService } from '../server-load/server-load.service';
import { AlertsService } from './alerts.service';
import { Telegram } from './telegram';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const NOW = new Date('2026-12-28T12:00:00Z');

describe('alerts to Telegram (S13.18)', () => {
  /** What the collection `alerts` holds. */
  let stored: Map<string, unknown>;
  let used: number;
  /** The manifests, the newest first. */
  let dumps: { at: string; verified: boolean; error?: string }[];
  const send = vi.fn<(text: string) => Promise<void>>();
  let warn: ReturnType<typeof vi.spyOn>;
  let service: AlertsService;

  const checked = (ago: number) => ({
    at: new Date(NOW.getTime() - ago).toISOString(),
    verified: true,
  });

  /** A new service with the same database: what a deploy does. */
  const start = (env: Record<string, unknown> = {}) =>
    new AlertsService(
      {
        exists: async ({ _id }: { _id: string }) =>
          stored.has(_id) ? { _id } : null,
        create: async (row: { _id: string }) => stored.set(row._id, row),
        deleteOne: async ({ _id }: { _id: string }) => stored.delete(_id),
      } as never,
      { send, on: env.on ?? true } as unknown as Telegram,
      {
        disk: async () => ({ total: 100, used, free: 100 - used }),
      } as unknown as ServerLoadService,
      { dumps: async () => dumps } as unknown as BackupsService,
      new ConfigService({
        BACKUP_ENABLED: true,
        ...env,
      }),
    );
  const texts = () => send.mock.calls.map(([text]) => text);

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW });
    stored = new Map();
    used = 40;
    dumps = [checked(DAY)];
    send.mockReset().mockResolvedValue();
    warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    service = start();
    // The greeting of the first check is tested on its own
    await service.check();
    send.mockClear();
  });
  afterEach(() => {
    service.onModuleDestroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('says once that the alerts are connected, also after a restart', async () => {
    stored.clear();
    await service.check();
    await start().check();
    expect(texts()).toEqual([expect.stringContaining('Тревога подключена')]);
  });

  it('is silent while everything is fine', async () => {
    await service.check();
    expect(send).not.toHaveBeenCalled();
  });

  describe('the disk', () => {
    it('80 % is still fine, more is one message', async () => {
      used = 80;
      await service.check();
      expect(send).not.toHaveBeenCalled();
      used = 81;
      await service.check();
      await service.check();
      expect(texts()).toEqual([expect.stringContaining('81 %')]);
    });

    it('a restart does not repeat the message', async () => {
      used = 90;
      await service.check();
      await start().check();
      expect(send).toHaveBeenCalledTimes(1);
    });

    it('says once that there is room again, and not at the very edge', async () => {
      used = 81;
      await service.check();
      used = 79;
      await service.check();
      expect(send).toHaveBeenCalledTimes(1);
      used = 75;
      await service.check();
      await service.check();
      expect(texts()[1]).toContain('Место на диске есть');
      expect(send).toHaveBeenCalledTimes(2);
    });
  });

  describe('the copy of the database', () => {
    it('26 hours are still fine, more is one message', async () => {
      dumps = [checked(26 * HOUR)];
      await service.check();
      expect(send).not.toHaveBeenCalled();
      dumps = [checked(8 * DAY)];
      await service.check();
      await service.check();
      expect(texts()).toEqual([
        expect.stringMatching(/не сделана вовремя.*20 декабря 2026/s),
      ]);
    });

    it('a dump that failed is a message, though the last checked one is fresh', async () => {
      dumps = [
        { at: NOW.toISOString(), verified: false, error: 'no database' },
        checked(HOUR),
      ];
      await service.check();
      expect(texts()).toEqual([expect.stringContaining('не прошла проверку')]);
    });

    it('no copy at all is a message too', async () => {
      dumps = [];
      await service.check();
      expect(texts()).toEqual([
        expect.stringContaining('проверенной на сервере нет'),
      ]);
    });

    it('a new copy ends the alert', async () => {
      dumps = [];
      await service.check();
      dumps = [checked(0)];
      await service.check();
      expect(texts()[1]).toContain('Копия базы снова свежая');
    });

    it('is not watched while the copies are off', async () => {
      dumps = [];
      await start({ BACKUP_ENABLED: false }).check();
      expect(send).not.toHaveBeenCalled();
    });
  });

  it('a message that did not go out is sent by the next check', async () => {
    used = 90;
    send.mockRejectedValueOnce(new Error('no answer'));
    await service.check();
    expect(warn).toHaveBeenCalledTimes(1);
    await service.check();
    await service.check();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('one check that fails does not stop the other', async () => {
    used = 90;
    dumps = [];
    send.mockRejectedValueOnce(new Error('no answer'));
    await service.check();
    expect(texts()[1]).toContain('Копия базы');
  });

  it('looks 10 minutes after the start, when the first dump is ready, then every hour', async () => {
    used = 90;
    service.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(10 * 60_000 - 1);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(1);
    used = 40;
    await vi.advanceTimersByTimeAsync(HOUR);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('does nothing without a bot', async () => {
    used = 90;
    const off = start({ on: false });
    off.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(DAY);
    expect(send).not.toHaveBeenCalled();
  });

  it('tells no address, only where to read what to do', async () => {
    used = 90;
    dumps = [];
    await service.check();
    for (const text of texts()) {
      expect(text.match(/https?:\/\/[^/\s]+/g)).toEqual(['https://github.com']);
    }
  });
});
