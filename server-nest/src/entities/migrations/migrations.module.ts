import { Module } from '@nestjs/common';
import { BackupsCoreModule } from '../backups/backups.core.module';
import { MongooseModule } from '@nestjs/mongoose';
import { Game, GameSchema } from '../games';
import { FileLoggerService } from 'src/shared/services/logger.service';
import { MediaModule } from '../media/media.module';
import { StatisticsModule } from '../statistics';
import { Player, PlayerSchema } from '../players';
import { User, UserSchema } from '../users';
import {
  MigrationRecord,
  MigrationRecordSchema,
} from './migration-record.schema';
import { MigrationsController } from './migrations.controller';
import { MigrationsService } from './migrations.service';

@Module({
  imports: [
    StatisticsModule,
    MediaModule,
    BackupsCoreModule,
    MongooseModule.forFeature([
      {
        name: User.name,
        schema: UserSchema,
      },
      {
        name: Player.name,
        schema: PlayerSchema,
      },
      {
        name: Game.name,
        schema: GameSchema,
      },
      {
        name: MigrationRecord.name,
        schema: MigrationRecordSchema,
      },
    ]),
  ],
  controllers: [MigrationsController],
  providers: [MigrationsService, FileLoggerService],
})
export class MigrationsModule {}
