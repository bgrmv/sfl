import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';

import { FeaturesModule } from '../features/features.module';
import { Game, GameSchema } from '../games/game.schema';
import { Player, PlayerSchema } from '../players/players.schema';
import { TagsModule } from '../tags/tags.module';
import { PreviewsController } from './previews.controller';
import { PreviewsService } from './previews.service';
import { PublicLeague } from './public-league';

@Module({
  imports: [
    ConfigModule,
    FeaturesModule,
    TagsModule,
    MongooseModule.forFeature([
      { name: Game.name, schema: GameSchema },
      { name: Player.name, schema: PlayerSchema },
    ]),
  ],
  controllers: [PreviewsController],
  providers: [PreviewsService, PublicLeague],
  exports: [PreviewsService],
})
export class PreviewsModule {}
