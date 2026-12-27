import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { vi } from 'vitest';

import { Telegram } from './telegram';

// Not the shape of a real token: the scanner of secrets reads the tests too
const TOKEN = 'bot-token-of-the-test';

describe('Telegram (S13.18)', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const telegram = (env: Record<string, string> = {}) =>
    new Telegram(
      new ConfigService({
        TELEGRAM_BOT_TOKEN: TOKEN,
        TELEGRAM_CHAT_ID: '42',
        ...env,
      }),
    );
  const answer = (status: number, body: unknown) =>
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(body), { status }),
    );

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sends the text to the chat of the owner', async () => {
    answer(200, { ok: true });
    await telegram().send('Диск');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(init!.method).toBe('POST');
    expect(JSON.parse(String(init!.body))).toMatchObject({
      chat_id: '42',
      text: 'Диск',
    });
  });

  it('says why Telegram refused, without the token', async () => {
    answer(400, { ok: false, description: 'Bad Request: chat not found' });
    const error = await telegram()
      .send('x')
      .catch(e => e);
    expect(error.message).toBe(
      'Telegram refused (400): Bad Request: chat not found',
    );
  });

  it('a failure of the network does not show the token', async () => {
    fetchMock.mockRejectedValueOnce(
      new TypeError(`fetch failed: https://api.telegram.org/bot${TOKEN}`),
    );
    const error = await telegram()
      .send('x')
      .catch(e => e);
    expect(error.message).toBe('Telegram does not answer');
    expect(error.cause).toBeUndefined();
  });

  it('is off without the token and the chat', () => {
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    expect(telegram().on).toBe(true);
    expect(telegram({ TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '' }).on).toBe(
      false,
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it('half of the settings is a warning, not a site that does not start', () => {
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    expect(telegram({ TELEGRAM_CHAT_ID: '' }).on).toBe(false);
    expect(String(warn.mock.calls[0][0])).toContain('TELEGRAM_CHAT_ID');
    expect(String(warn.mock.calls[0][0])).not.toContain(TOKEN);
  });
});
