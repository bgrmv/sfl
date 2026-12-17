import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { resolve } from 'node:path';
import { AppModule } from '../app.module';
import { auditData } from './data-audit';
import { assertDevDatabase } from './guard';

/**
 * `pnpm db:audit` (S4.4): the audit of the local database, usually a fresh copy
 * of production from `pnpm db:pull-prod`. Read only; counts, field names and ids.
 */
async function main() {
  try {
    process.loadEnvFile(resolve(process.cwd(), '.env'));
  } catch {
    // no .env: the environment must hold the settings
  }
  process.env.NODE_ENV ??= 'development';
  assertDevDatabase({
    url: process.env.DATABASE_URL,
    dbName: process.env.DATABASE_DB,
    stage: process.env.STAGE,
    nodeEnv: process.env.NODE_ENV,
  });

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const report = await auditData(app.get<Connection>(getConnectionToken()));
    const summary = Object.fromEntries(
      Object.entries(report.collections).map(([name, c]) => [
        name,
        {
          count: c.count,
          model: c.model ?? null,
          unknownFields: c.unknownFields,
        },
      ]),
    );
    const full = process.argv.includes('--fields');
    console.log(
      JSON.stringify(
        { ...report, collections: full ? report.collections : summary },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
