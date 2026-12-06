import { NestFactory } from '@nestjs/core';
import { resolve } from 'node:path';
import { AppModule } from '../app.module';
import { adaptToCurrentModel } from './adapt';
import { assertDevDatabase } from './guard';

/** `pnpm db:adapt`: a restored copy of production is brought to the current model (ADR 0023). */
async function main() {
  try {
    process.loadEnvFile(resolve(process.cwd(), '.env'));
  } catch {
    // no .env: the environment must hold the settings
  }
  process.env.NODE_ENV ??= 'development';

  // It writes (recalculated metadata): only the local database of the dev-container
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
    const report = await adaptToCurrentModel(app);
    const { skipped, failedBatches, ...totals } = report.recalculate;
    console.log(
      JSON.stringify(
        {
          ...report,
          recalculate: {
            ...totals,
            skipped: skipped.map(s => `${s.season}/${s.number}: ${s.reason}`),
            failedBatches: failedBatches.length,
          },
        },
        null,
        2,
      ),
    );
    if (failedBatches.length || !report.stableAfterRecalculation) {
      process.exitCode = 2;
    }
  } finally {
    await app.close();
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
