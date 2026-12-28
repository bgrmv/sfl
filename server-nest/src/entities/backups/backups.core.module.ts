import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AgeEncryptor } from './age-encryptor';
import { BackupsService } from './backups.service';
import { MongoDumper } from './mongo-dumper';
import { RestoreCheck } from './restore-check';

/** Makes a dump, without the schedule: the command of the deploy takes only this (S6.12). */
@Module({
  imports: [ConfigModule],
  providers: [BackupsService, MongoDumper, AgeEncryptor, RestoreCheck],
  exports: [BackupsService],
})
export class BackupsCoreModule {}
