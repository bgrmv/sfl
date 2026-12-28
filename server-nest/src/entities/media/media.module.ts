import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { MongooseModule } from '@nestjs/mongoose';

import { Game, GameSchema } from '../games/game.schema';
import { TagsModule } from '../tags/tags.module';
import { incomingFiles } from './incoming';
import { MediaController } from './media.controller';
import { Media, MediaSchema } from './media.schema';
import { MediaService } from './media.service';

@Module({
  imports: [
    ConfigModule,
    TagsModule,
    MulterModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: incomingFiles,
    }),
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
