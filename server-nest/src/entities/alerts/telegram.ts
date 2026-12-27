import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const TIMEOUT_MS = 10_000;

/** Messages of a bot to one chat, the one of the owner. */
@Injectable()
export class Telegram {
  /** False: no bot is set, nothing is sent. */
  readonly on: boolean;
  private readonly token: string;
  private readonly chat: string;

  constructor(config: ConfigService) {
    this.token = config.getOrThrow<string>('TELEGRAM_BOT_TOKEN');
    this.chat = config.getOrThrow<string>('TELEGRAM_CHAT_ID');
    this.on = Boolean(this.token && this.chat);
    if (!this.on && (this.token || this.chat)) {
      new Logger(Telegram.name).warn(
        'No alerts: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are needed both',
      );
    }
  }

  async send(text: string): Promise<void> {
    let answer: Response;
    try {
      answer = await fetch(
        `https://api.telegram.org/bot${this.token}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: this.chat,
            text,
            link_preview_options: { is_disabled: true },
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
    } catch {
      // The token is a part of the address, and an error of fetch may carry the address
      throw new Error('Telegram does not answer');
    }
    if (!answer.ok) {
      const { description } = (await answer.json().catch(() => ({}))) as {
        description?: string;
      };
      throw new Error(`Telegram refused (${answer.status}): ${description}`);
    }
  }
}
