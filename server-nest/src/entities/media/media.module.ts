import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';

import { Game, GameSchema } from '../games/game.schema';
import { TagsModule } from '../tags/tags.module';
import { MediaController } from './media.controller';
import { Media, MediaSchema } from './media.schema';
import { MediaService } from './media.service';

@Module({
  imports: [
    ConfigModule,
    TagsModule,
    MongooseModule.forFeature([
      { name: Media.name, schema: MediaSchema },
      { name: Game.name, schema: GameSchema },
    ]),
  ],
  providers: [MediaService],
  controllers: [MediaController],
  exports: [MediaService],
})
export class MediaModule {}
