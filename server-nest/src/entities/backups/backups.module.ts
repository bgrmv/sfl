import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';

import { BackupsService } from './backups.service';
import { MongoDumper } from './mongo-dumper';

@Module({
  imports: [ConfigModule, ScheduleModule.forRoot()],
  providers: [BackupsService, MongoDumper],
  exports: [BackupsService],
})
export class BackupsModule {}
