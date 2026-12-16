import type { ConfigService } from '@nestjs/config';

/**
 * Local development, never production: `STAGE=development` and a `NODE_ENV`
 * other than `production`. Outside production the server refuses a database
 * that is not local (ADR 0023), so what this opens reaches only a local one.
 */
export function isDevelopment(config: ConfigService): boolean {
  return (
    config.get('STAGE') === 'development' &&
    process.env.NODE_ENV !== 'production'
  );
}
