import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';

import { BackupsCoreModule } from '../backups/backups.core.module';
import { ServerLoadModule } from '../server-load/server-load.module';
import { Alert, AlertSchema } from './alert.schema';
import { AlertsService } from './alerts.service';
import { Telegram } from './telegram';

@Module({
  imports: [
    ConfigModule,
    BackupsCoreModule,
    ServerLoadModule,
    MongooseModule.forFeature([{ name: Alert.name, schema: AlertSchema }]),
  ],
  providers: [AlertsService, Telegram],
})
export class AlertsModule {}
