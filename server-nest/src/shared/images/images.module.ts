import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ImagesService } from './images.service';

/** Global: one queue of photos for the whole app, whoever sends them. */
@Global()
@Module({
  imports: [ConfigModule],
  providers: [ImagesService],
  exports: [ImagesService],
})
export class ImagesModule {}
