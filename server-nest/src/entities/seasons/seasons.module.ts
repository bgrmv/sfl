import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Game, GameSchema } from '../games/game.schema';
import { Player, PlayerSchema } from '../players/players.schema';
import { StatisticsModule } from '../statistics';
import { User, UserSchema } from '../users/users.schema';
import { SEASON_CLOSING, SeasonClosingSchema } from './season-closing.schema';
import { SeasonLockService } from './season-lock.service';
import { SeasonsController } from './seasons.controller';
import { SeasonsService } from './seasons.service';

/** Games and players ask `SeasonLockService`; this module knows only their schemas. */
@Module({
  imports: [
    StatisticsModule,
    MongooseModule.forFeature([
      { name: SEASON_CLOSING, schema: SeasonClosingSchema },
      { name: Game.name, schema: GameSchema },
      { name: Player.name, schema: PlayerSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [SeasonsController],
  providers: [SeasonsService, SeasonLockService],
  exports: [SeasonLockService],
})
export class SeasonsModule {}
