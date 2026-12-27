import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';

import { ImagesModule } from 'src/shared/images/images.module';
import { Media, MediaSchema } from '../media/media.schema';
import { ServerLoadController } from './server-load.controller';
import { ServerLoadService } from './server-load.service';
import { ServerSample, ServerSampleSchema } from './server-sample.schema';

@Module({
  imports: [
    ConfigModule,
    ImagesModule,
    MongooseModule.forFeature([
      { name: ServerSample.name, schema: ServerSampleSchema },
      { name: Media.name, schema: MediaSchema },
    ]),
  ],
  controllers: [ServerLoadController],
  providers: [ServerLoadService],
  exports: [ServerLoadService],
})
export class ServerLoadModule {}
