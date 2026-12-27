// The alerts to Telegram (S13.18) in the real app: the state is kept in the database.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AlertsService } from '../../src/entities/alerts/alerts.service';
import { ServerLoadService } from '../../src/entities/server-load/server-load.service';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: alerts to Telegram', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({
      TELEGRAM_BOT_TOKEN: 'bot-token-of-the-test',
      TELEGRAM_CHAT_ID: '42',
    });
  });
  afterAll(() => t.close());

  it('one message for a full disk and one when there is room again', async () => {
    const sent: string[] = [];
    vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)).text);
      return new Response('{"ok":true}');
    });
    const alerts = t.app.get(AlertsService);
    const disk = vi.spyOn(t.app.get(ServerLoadService), 'disk');

    disk.mockResolvedValue({ total: 100, used: 90, free: 10 });
    await alerts.check();
    await alerts.check();
    expect(sent).toHaveLength(2); // the greeting and the disk
    expect(await t.model('Alert').distinct('_id')).toEqual([
      'connected',
      'disk',
    ]);

    disk.mockResolvedValue({ total: 100, used: 40, free: 60 });
    await alerts.check();
    await alerts.check();
    expect(sent).toHaveLength(3);
    expect(await t.model('Alert').distinct('_id')).toEqual(['connected']);
  });
});
