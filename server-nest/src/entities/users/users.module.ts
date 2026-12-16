import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FileLoggerService } from 'src/shared/services/logger.service';
import { AccessRequest, AccessRequestSchema } from './access-request.schema';
import { AccessRequestsController } from './access-requests.controller';
import { AccessRequestsService } from './access-requests.service';
import { MeController } from './me.controller';
import { UsersController } from './users.controller';
import { User, UserSchema } from './users.schema';
import { UsersService } from './users.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: User.name,
        schema: UserSchema,
      },
      { name: AccessRequest.name, schema: AccessRequestSchema },
    ]),
  ],
  controllers: [UsersController, MeController, AccessRequestsController],
  exports: [UsersService],
  providers: [UsersService, AccessRequestsService, FileLoggerService],
})
export class UsersModule {}
