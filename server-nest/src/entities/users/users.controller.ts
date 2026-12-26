import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Put,
  Query,
  Req,
  NotFoundException,
  Param,
} from '@nestjs/common';
import {
  accountStateInputSchema,
  adminUserUpdateInputSchema,
  fanInputSchema,
  openApiRef,
  linkPlayerInputSchema,
  topFansQuerySchema,
  userBlockInputSchema,
  userInviteInputSchema,
  userRolesInputSchema,
} from '@sfl/schemas';
import type {
  AccountStateInput,
  AdminUserUpdateInput,
  FanInput,
  LinkPlayerInput,
  TopFansQuery,
  UserBlockInput,
  UserInviteInput,
  UserRolesInput,
} from '@sfl/schemas';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { PlayerClaimsService } from './player-claims.service';
import { actorOf, UsersService } from './users.service';
import { Can } from '../../shared/decorators/can.decorator';
import { Public } from '../../shared/decorators/public.decorator';
import { refusal } from 'src/shared/utils/refusal';

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(
    private usersService: UsersService,
    private claims: PlayerClaimsService,
  ) {}

  /**
   * The staff links a person to a player without a claim (S10.91): the same
   * merge as an approved claim. The answer is the user who stays.
   */
  @Can('claims.answer')
  @Post(':id/player')
  @HttpCode(200)
  @ApiBody({ schema: openApiRef('LinkPlayerInput') })
  @Answers({ type: 'object', properties: { userId: { type: 'string' } } })
  async linkPlayer(
    @Req() req: Request,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(linkPlayerInputSchema))
    { playerId }: LinkPlayerInput,
  ) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }
    return { userId: await this.claims.link(id, playerId, actorOf(req)) };
  }

  // Thresholds from docs/access-matrix.md (ADR 0030); a route without @Roles is ADMIN only
  @Can('users.roles')
  @Get()
  @Answers(['AdminUser'])
  list() {
    return this.usersService.listForAdmin();
  }

  /** ADMIN only (S10.93): an account by the Google address, without a player. */
  @Can('users.edit')
  @Post()
  @ApiBody({ schema: openApiRef('UserInviteInput') })
  @Answers('AdminUser')
  invite(
    @Req() req: Request,
    @Body(new ZodValidationPipe(userInviteInputSchema)) input: UserInviteInput,
  ) {
    return this.usersService.invite(input, {
      roles: (req as any).user.roles ?? [],
    });
  }

  /**
   * Who may sign the story of a game (S10.132): for whoever fills games, only the id and the
   * name shown under a story. Before ':id'.
   */
  @Can('games.edit')
  @Get('story-authors')
  @Answers(['StoryAuthorOption'])
  storyAuthors() {
    return this.usersService.storyAuthors();
  }

  /**
   * Who may be chosen as a fan of a game (S10.141): players, signed-in users and fans, with the
   * group Recent. For whoever fills games; no address. Before ':id'.
   */
  @Can('games.edit')
  @Get('fan-options')
  @Answers(['FanOption'])
  fanOptions() {
    return this.usersService.fanOptions();
  }

  /**
   * The best fans (S10.141): over the career or in a season, by the published games. Public,
   * with the public names only (a nickname or "Anna O."). Before ':id'.
   */
  @Public()
  @Get('top-fans')
  @Answers(['TopFan'])
  topFans(
    @Query(new ZodValidationPipe(topFansQuerySchema)) query: TopFansQuery,
  ) {
    return this.usersService.topFans({
      season: query.season === undefined ? undefined : Number(query.season),
      limit: query.limit === undefined ? 10 : Number(query.limit),
    });
  }

  /** A new fan (S10.141): a person written down by name, without a sign-in; 409 for the same name. */
  @Can('games.edit')
  @Post('fans')
  @ApiBody({ schema: openApiRef('FanInput') })
  @Answers('FanOption')
  createFan(@Body(new ZodValidationPipe(fanInputSchema)) body: FanInput) {
    return this.usersService.createFan(body);
  }

  /** ADMIN only (S10.93): the card of an account, as the person sees the own profile. */
  @Can('users.roles')
  @Get(':id')
  @Answers('Profile')
  card(@Param('id') id: string) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }
    return this.usersService.profile(id, 'wholeName');
  }

  /** ADMIN only (S10.93): the own fields of the person and the Google address. */
  @Can('users.edit')
  @Patch(':id')
  @ApiBody({ schema: openApiRef('UserUpdateInput') })
  @Answers('Profile')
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
  @Can('users.roles')
  @Patch(':id/roles')
  @ApiBody({ schema: openApiRef('UserRolesInput') })
  @Answers('AdminUser')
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
  @Can('users.unlink')
  @Delete(':id/google')
  @Answers(null)
  async detachGoogle(@Req() req: Request, @Param('id') id: string) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }

    if (!(await this.usersService.detachGoogle(id, actorOf(req)))) {
      throw new NotFoundException(refusal('USER_NOT_FOUND'));
    }
  }

  /** ADMIN only (S8.21): the person is signed out and cannot sign in again. */
  @Can('users.roles')
  @Post(':id/block')
  @HttpCode(200)
  @ApiBody({ schema: openApiRef('UserBlockInput') })
  @Answers('AdminUser')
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

  /** ADMIN only (S8.32): archived, deceased or active again; nobody is deleted. */
  @Can('users.state')
  @Put(':id/state')
  @ApiBody({ schema: openApiRef('AccountStateInput') })
  @Answers('AdminUser')
  async setState(
    @Req() req: Request,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(accountStateInputSchema))
    { state }: AccountStateInput,
  ) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }
    return this.usersService.setState(id, state, actorOf(req));
  }

  /** ADMIN only (S8.21). */
  @Can('users.roles')
  @Post(':id/unblock')
  @HttpCode(200)
  @Answers('AdminUser')
  async unblock(@Req() req: Request, @Param('id') id: string) {
    if (!UUID_PATTERN.test(id)) {
      throw new BadRequestException('Invalid user id');
    }
    return this.usersService.unblock(id, actorOf(req));
  }
}
