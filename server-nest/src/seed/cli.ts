import { NestFactory } from '@nestjs/core';
import { join, resolve } from 'node:path';
import { AppModule } from '../app.module';
import { seedDev } from './dev-seed';
import { assertDevDatabase } from './guard';
import { webPictures } from './pictures';

/** `pnpm seed:dev`: the local league, the same on every run. */
async function main() {
  try {
    // Same file the server reads; variables already set win
    process.loadEnvFile(resolve(process.cwd(), '.env'));
  } catch {
    // no .env: the environment must hold the settings
  }
  process.env.NODE_ENV ??= 'development';

  // Before anything connects: the seed deletes data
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
    const mediaDir = resolve(process.env.MEDIA_DIR || './_media');
    const summary = await seedDev(app, {
      mediaDir,
      pictures: webPictures(join(mediaDir, '.seed-cache')),
    });
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await app.close();
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
