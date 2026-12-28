import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { BACKUP_REASONS, type BackupReason } from '@sfl/schemas';

import configuration from './config/configuration';
import { BackupsCoreModule } from './entities/backups/backups.core.module';
import { BackupsService } from './entities/backups/backups.service';

/** The deploy waits for a running dump instead of failing. */
const WAIT = 15 * 60_000;

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: '.env',
      load: [configuration],
      isGlobal: true,
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('DATABASE_URL'),
        dbName: config.getOrThrow<string>('DATABASE_DB'),
      }),
    }),
    BackupsCoreModule,
  ],
})
class BackupCliModule {}

/**
 * `node dist/backup-cli predeploy`: one checked dump, for the deploy before the new version
 * starts (S6.12). Exit code 1: there is no checked dump.
 */
async function main() {
  const logger = new Logger('BackupCli');
  const asked = process.argv[2] ?? 'predeploy';
  const reason = BACKUP_REASONS.find(r => r === asked) as
    BackupReason | undefined;
  if (!reason) throw new Error(`Unknown reason: ${asked}`);

  const app = await NestFactory.createApplicationContext(BackupCliModule, {
    logger: ['log', 'warn', 'error'],
  });
  try {
    const backups = app.get(BackupsService);
    if (!backups.enabled) {
      logger.log('BACKUP_ENABLED is false: no dump');
      return;
    }
    const dump = await backups.create(reason, { wait: WAIT });
    if (!dump.verified) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

main().catch(error => {
  new Logger('BackupCli').error(
    error instanceof Error ? error.message : String(error),
  );
  process.exitCode = 1;
});
