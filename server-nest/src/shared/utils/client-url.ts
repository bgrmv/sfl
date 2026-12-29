import type { ConfigService } from '@nestjs/config';

/** The address of the client app, as CORS knows it: the port is dropped when it is the default one. */
export function clientUrl(config: ConfigService): string {
  const host = config.getOrThrow<string>('CLIENT_HOSTNAME');
  const port = Number(config.get('CLIENT_PORT'));
  return port && port !== 80 && port !== 443 ? `${host}:${port}` : host;
}

/** The address of the site for links that live outside of it: `PUBLIC_URL`, else the client app (S10.78). */
export const siteUrl = (config: ConfigService): string =>
  (config.get<string>('PUBLIC_URL') || clientUrl(config)).replace(/\/+$/, '');
