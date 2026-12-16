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
import { UsersService } from './users.service';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  // ADMIN only (default for routes without @Roles)
  @Get()
  list() {
    return this.usersService.listForAdmin();
  }

  /** ADMIN only (S10.93): an account by the Google address, without a player. */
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
  @Get(':id')
  card(@Param('id') id: string) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }
    return this.usersService.profile(id);
  }

  /** ADMIN only (S10.93): the own fields of the person and the Google address. */
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminUserUpdateInputSchema))
    input: AdminUserUpdateInput,
  ) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }
    return this.usersService.updateProfile(id, input);
  }

  // ADMIN only: giving roles is not for a moderator
  @Patch(':id/roles')
  async setRoles(
    @Req() req: Request,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(userRolesInputSchema))
    { roles }: UserRolesInput,
  ) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }

    const { _id, roles: own } = (req as any).user;
    return this.usersService.setRoles(id, roles, { id: _id, roles: own ?? [] });
  }

  /** ADMIN only: the next sign-in with Google under the email links a new account (S8.19). */
  @Delete(':id/google')
  async detachGoogle(@Param('id') id: string) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }

    if (!(await this.usersService.detachGoogle(id))) {
      throw new NotFoundException('User is not found');
    }
  }

  /** ADMIN only (S8.21): the person is signed out and cannot sign in again. */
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
    return this.usersService.block(id, reason, (req as any).user._id);
  }

  /** ADMIN only (S8.21). */
  @Post(':id/unblock')
  @HttpCode(200)
  async unblock(@Param('id') id: string) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }
    return this.usersService.unblock(id);
  }
}
