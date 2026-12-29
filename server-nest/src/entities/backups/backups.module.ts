import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AuditModule } from '../audit/audit.module';
import { BackupsController } from './backups.controller';
import { BackupsCoreModule } from './backups.core.module';
import { BackupsScheduler } from './backups.scheduler';

@Module({
  imports: [ConfigModule, AuditModule, BackupsCoreModule],
  controllers: [BackupsController],
  providers: [BackupsScheduler],
  exports: [BackupsCoreModule],
})
export class BackupsModule {}
