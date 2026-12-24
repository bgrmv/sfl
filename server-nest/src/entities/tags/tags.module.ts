import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Game, GameSchema } from '../games/game.schema';
import { Media, MediaSchema } from '../media/media.schema';
import { Player, PlayerSchema } from '../players/players.schema';
import { StatisticsModule } from '../statistics/statistics.module';
import { Tag, TagSchema } from './tag.schema';
import { TagsController } from './tags.controller';
import { TagsService } from './tags.service';

@Module({
  imports: [
    StatisticsModule,
    MongooseModule.forFeature([
      { name: Tag.name, schema: TagSchema },
      { name: Game.name, schema: GameSchema },
      { name: Player.name, schema: PlayerSchema },
      { name: Media.name, schema: MediaSchema },
    ]),
  ],
  controllers: [TagsController],
  providers: [TagsService],
  exports: [TagsService],
})
export class TagsModule {}
