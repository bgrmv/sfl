import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { profileInputSchema } from '@sfl/schemas';
import type { ProfileInput } from '@sfl/schemas';
import type { Request } from 'express';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { PermissionsService } from '../permissions/permissions.service';
import { UsersService } from './users.service';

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
}
