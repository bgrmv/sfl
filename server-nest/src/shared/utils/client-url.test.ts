import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';

import { clientUrl, siteUrl } from './client-url';

const config = (env: Record<string, string>) =>
  ({
    get: (key: string) => env[key],
    getOrThrow: (key: string) => env[key],
  }) as unknown as ConfigService;
const CLIENT_HOSTNAME = 'https://sfl.test';

describe('the address of the site', () => {
  it('names the port only when a browser would', () => {
    expect(clientUrl(config({ CLIENT_HOSTNAME, CLIENT_PORT: '4200' }))).toBe(
      'https://sfl.test:4200',
    );
    for (const port of ['80', '443', ''])
      expect(clientUrl(config({ CLIENT_HOSTNAME, CLIENT_PORT: port }))).toBe(
        CLIENT_HOSTNAME,
      );
  });

  it('is PUBLIC_URL without the last slash, else the address of the client (S10.78)', () => {
    expect(
      siteUrl(config({ CLIENT_HOSTNAME, PUBLIC_URL: 'https://league.test/' })),
    ).toBe('https://league.test');
    expect(siteUrl(config({ CLIENT_HOSTNAME }))).toBe(CLIENT_HOSTNAME);
  });
});
