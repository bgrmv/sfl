import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FileLoggerService } from 'src/shared/services/logger.service';
import { AccessRequest, AccessRequestSchema } from './access-request.schema';
import { AccessRequestsController } from './access-requests.controller';
import { AccessRequestsService } from './access-requests.service';
import { MeController } from './me.controller';
import { PlayerClaim, PlayerClaimSchema } from './player-claim.schema';
import { PlayerClaimsController } from './player-claims.controller';
import { PlayerClaimsService } from './player-claims.service';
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
      { name: PlayerClaim.name, schema: PlayerClaimSchema },
    ]),
  ],
  controllers: [
    UsersController,
    MeController,
    AccessRequestsController,
    PlayerClaimsController,
  ],
  exports: [UsersService],
  providers: [
    UsersService,
    AccessRequestsService,
    PlayerClaimsService,
    FileLoggerService,
  ],
})
export class UsersModule {}
