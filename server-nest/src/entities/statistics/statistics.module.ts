import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FileLoggerService } from 'src/shared/services/logger.service';
import { Game, GameSchema } from '../games/game.schema';
import { Player, PlayerSchema } from '../players/players.schema';
import { ForecastService } from './forecast.service';
import { PlayerMetadataService } from './player-metadata.service';
import { PublishedGamesCache } from './published-games.cache';
import { TransactionService } from './transaction.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Player.name, schema: PlayerSchema },
      { name: Game.name, schema: GameSchema },
    ]),
  ],
  providers: [
    ForecastService,
    PlayerMetadataService,
    PublishedGamesCache,
    TransactionService,
    FileLoggerService,
  ],
  exports: [
    ForecastService,
    PlayerMetadataService,
    PublishedGamesCache,
    TransactionService,
  ],
})
export class StatisticsModule {}
