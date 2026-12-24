import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import {
  openApiRef,
  playerClaimInputSchema,
  playerClaimRejectSchema,
} from '@sfl/schemas';
import type { PlayerClaimInput, PlayerClaimReject } from '@sfl/schemas';
import type { Request } from 'express';
import { Can } from 'src/shared/decorators/can.decorator';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { ObjectIdPipe } from 'src/shared/pipes/object-id.pipe';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { PlayerClaimsService } from './player-claims.service';
import { actorOf } from './users.service';

const me = (req: Request) => String((req as any).user._id);

/** "This is me" (S10.91, ADR 0027). */
@ApiTags('claims')
@Controller('claims')
export class PlayerClaimsController {
  constructor(private readonly claims: PlayerClaimsService) {}

  @Roles() // any signed-in person, for the own claim
  @Post()
  @ApiBody({ schema: openApiRef('PlayerClaimInput') })
  @Answers('PlayerClaim')
  create(
    @Req() req: Request,
    @Body(new ZodValidationPipe(playerClaimInputSchema))
    input: PlayerClaimInput,
  ) {
    return this.claims.create(me(req), input);
  }

  @Roles()
  @Get('mine')
  @Answers({ nullable: true, allOf: [openApiRef('PlayerClaim')] })
  mine(@Req() req: Request) {
    return this.claims.mine(me(req));
  }

  @Roles()
  @Post(':id/cancel')
  @HttpCode(200)
  @Answers('PlayerClaim')
  cancel(@Req() req: Request, @Param('id', ObjectIdPipe) id: string) {
    return this.claims.cancel(me(req), id);
  }

  @Can('claims.answer')
  @Get()
  @Answers(['PlayerClaim'])
  queue() {
    return this.claims.queue();
  }

  @Can('claims.answer')
  @Post(':id/approve')
  @HttpCode(200)
  @Answers('PlayerClaimDecision')
  approve(@Req() req: Request, @Param('id', ObjectIdPipe) id: string) {
    return this.claims.approve(id, actorOf(req));
  }

  @Can('claims.answer')
  @Post(':id/reject')
  @HttpCode(200)
  @ApiBody({ schema: openApiRef('PlayerClaimReject') })
  @Answers('PlayerClaim')
  reject(
    @Req() req: Request,
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(playerClaimRejectSchema))
    { reason }: PlayerClaimReject,
  ) {
    return this.claims.reject(id, me(req), reason);
  }
}
