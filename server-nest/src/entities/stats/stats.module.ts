import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Game, GameSchema } from '../games/game.schema';
import { PermissionsModule } from '../permissions/permissions.module';
import { Player, PlayerSchema } from '../players/players.schema';
import { StatisticsModule } from '../statistics';
import { User, UserSchema } from '../users';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';

@Module({
  imports: [
    PermissionsModule,
    StatisticsModule,
    MongooseModule.forFeature([
      { name: Game.name, schema: GameSchema },
      { name: Player.name, schema: PlayerSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [StatsController],
  providers: [StatsService],
})
export class StatsModule {}
