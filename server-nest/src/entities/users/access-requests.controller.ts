import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  accessRequestApproveInputSchema,
  accessRequestInputSchema,
} from '@sfl/schemas';
import type {
  AccessRequestApproveInput,
  AccessRequestInput,
} from '@sfl/schemas';
import type { Request } from 'express';
import { Public } from 'src/shared/decorators/public.decorator';
import { ObjectIdPipe } from 'src/shared/pipes/object-id.pipe';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { AccessRequestsService } from './access-requests.service';
import { Roles } from '../../shared/decorators/roles.decorator';
import { EnumRole } from '../roles/constants';

/** Requests for access from the sign-in page (S8.26). */
@ApiTags('access-requests')
@Controller('access-requests')
export class AccessRequestsController {
  constructor(private readonly requests: AccessRequestsService) {}

  // Open to visitors; the rate per address is limited by the `sign-in-ip` throttler
  @Public()
  @Post()
  create(
    @Body(new ZodValidationPipe(accessRequestInputSchema))
    input: AccessRequestInput,
  ) {
    return this.requests.create(input);
  }

  // Thresholds from docs/access-matrix.md (ADR 0030); a route without @Roles is ADMIN only
  @Roles(EnumRole.Editor)
  @Get()
  list() {
    return this.requests.list();
  }

  /** ADMIN only: the account is made with the role, the request leaves. */
  @Roles(EnumRole.Editor)
  @Post(':id/approve')
  approve(
    @Req() req: Request,
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(accessRequestApproveInputSchema))
    { role }: AccessRequestApproveInput,
  ) {
    return this.requests.approve(id, role, {
      roles: (req as any).user.roles ?? [],
    });
  }

  /** ADMIN only: the request and the address leave. */
  @Roles(EnumRole.Editor)
  @Post(':id/reject')
  @HttpCode(200)
  async reject(@Param('id', ObjectIdPipe) id: string) {
    await this.requests.reject(id);
  }
}
