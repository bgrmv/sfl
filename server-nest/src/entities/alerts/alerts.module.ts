import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';

import { BackupsModule } from '../backups/backups.module';
import { ServerLoadModule } from '../server-load/server-load.module';
import { Alert, AlertSchema } from './alert.schema';
import { AlertsService } from './alerts.service';
import { Telegram } from './telegram';

@Module({
  imports: [
    ConfigModule,
    BackupsModule,
    ServerLoadModule,
    MongooseModule.forFeature([{ name: Alert.name, schema: AlertSchema }]),
  ],
  providers: [AlertsService, Telegram],
})
export class AlertsModule {}
