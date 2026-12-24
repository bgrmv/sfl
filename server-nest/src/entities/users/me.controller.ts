import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { profileInputSchema } from '@sfl/schemas';
import type { ProfileInput } from '@sfl/schemas';
import type { Request } from 'express';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { PermissionsService } from '../permissions/permissions.service';
import { actorOf, UsersService } from './users.service';

/** The own account of the signed-in person (S10.90): only ever the caller's own. */
@ApiTags('me')
@Controller('me')
export class MeController {
  constructor(
    private readonly users: UsersService,
    private readonly permissions: PermissionsService,
  ) {}

  /** The actions open to the caller (S8.28): the client hides what the server would refuse. */
  @Roles()
  @Get('permissions')
  async permissionsOf(@Req() req: Request) {
    return {
      keys: await this.permissions.keysOf((req as any).user.roles ?? []),
    };
  }

  @Roles() // any signed-in user
  @Get()
  get(@Req() req: Request) {
    return this.users.profile((req as any).user._id);
  }

  @Roles()
  @Patch()
  update(
    @Req() req: Request,
    @Body(new ZodValidationPipe(profileInputSchema)) input: ProfileInput,
  ) {
    return this.users.updateProfile((req as any).user._id, input);
  }

  /**
   * The person leaves (S8.20): the account is anonymized as in S8.4, every
   * session ends, the comments stay under "Former user". An administrator
   * passes the role on first, so the league is never left without one.
   */
  @Roles()
  @Delete()
  async leave(@Req() req: Request) {
    const user = (req as any).user;
    if ((user.roles ?? []).includes('ADMIN')) {
      throw new BadRequestException(
        'An administrator cannot delete the own account: pass the role on first',
      );
    }
    await this.users.anonymize(String(user._id), actorOf(req));
    return { deleted: true };
  }
}
