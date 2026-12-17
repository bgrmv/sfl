import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  NotFoundException,
  Param,
} from '@nestjs/common';
import {
  adminUserUpdateInputSchema,
  userBlockInputSchema,
  userInviteInputSchema,
  userRolesInputSchema,
} from '@sfl/schemas';
import type {
  AdminUserUpdateInput,
  UserBlockInput,
  UserInviteInput,
  UserRolesInput,
} from '@sfl/schemas';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { AccountActor, UsersService } from './users.service';
import { Roles } from '../../shared/decorators/roles.decorator';
import { EnumRole } from '../roles/constants';

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The person behind the token, as the account rules of `UsersService` need it. */
const actorOf = (req: Request): AccountActor => {
  const user = (req as any).user;
  return { id: String(user._id), roles: user.roles ?? [] };
};

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  // Thresholds from docs/access-matrix.md (ADR 0030); a route without @Roles is ADMIN only
  @Roles(EnumRole.Moderator)
  @Get()
  list() {
    return this.usersService.listForAdmin();
  }

  /** ADMIN only (S10.93): an account by the Google address, without a player. */
  @Roles(EnumRole.Editor)
  @Post()
  invite(
    @Req() req: Request,
    @Body(new ZodValidationPipe(userInviteInputSchema)) input: UserInviteInput,
  ) {
    return this.usersService.invite(input, {
      roles: (req as any).user.roles ?? [],
    });
  }

  /** ADMIN only (S10.93): the card of an account, as the person sees the own profile. */
  @Roles(EnumRole.Moderator)
  @Get(':id')
  card(@Param('id') id: string) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }
    return this.usersService.profile(id);
  }

  /** ADMIN only (S10.93): the own fields of the person and the Google address. */
  @Roles(EnumRole.Editor)
  @Patch(':id')
  update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminUserUpdateInputSchema))
    input: AdminUserUpdateInput,
  ) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }
    return this.usersService.updateAccount(id, input, actorOf(req));
  }

  // A moderator and higher give a role below their own (ADR 0030)
  @Roles(EnumRole.Moderator)
  @Patch(':id/roles')
  async setRoles(
    @Req() req: Request,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(userRolesInputSchema))
    { role }: UserRolesInput,
  ) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }

    const { _id, roles: own } = (req as any).user;
    return this.usersService.setRoles(id, role ? [role] : [], {
      id: _id,
      roles: own ?? [],
    });
  }

  /** ADMIN only: the next sign-in with Google under the email links a new account (S8.19). */
  @Delete(':id/google')
  async detachGoogle(@Req() req: Request, @Param('id') id: string) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }

    if (!(await this.usersService.detachGoogle(id, actorOf(req)))) {
      throw new NotFoundException('User is not found');
    }
  }

  /** ADMIN only (S8.21): the person is signed out and cannot sign in again. */
  @Roles(EnumRole.Moderator)
  @Post(':id/block')
  @HttpCode(200)
  async block(
    @Req() req: Request,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(userBlockInputSchema))
    { reason }: UserBlockInput,
  ) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }
    return this.usersService.block(id, reason, actorOf(req));
  }

  /** ADMIN only (S8.21). */
  @Roles(EnumRole.Moderator)
  @Post(':id/unblock')
  @HttpCode(200)
  async unblock(@Req() req: Request, @Param('id') id: string) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }
    return this.usersService.unblock(id, actorOf(req));
  }
}
