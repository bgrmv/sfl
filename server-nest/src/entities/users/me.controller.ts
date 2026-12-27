import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Put,
  Req,
} from '@nestjs/common';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import {
  birthdayInputSchema,
  openApiRef,
  preferencesInputSchema,
  profileInputSchema,
  surnameInputSchema,
  nicknameInputSchema,
} from '@sfl/schemas';
import type {
  BirthdayInput,
  PreferencesInput,
  ProfileInput,
  SurnameInput,
  NicknameInput,
} from '@sfl/schemas';
import type { Request } from 'express';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { PermissionsService } from '../permissions/permissions.service';
import { actorOf, UsersService } from './users.service';
import { refusal } from 'src/shared/utils/refusal';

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
  @Answers('MyPermissions')
  async permissionsOf(@Req() req: Request) {
    return {
      keys: await this.permissions.keysOf((req as any).user.roles ?? []),
    };
  }

  @Roles() // any signed-in user
  @Get()
  @Answers('Profile')
  get(@Req() req: Request) {
    return this.users.profile((req as any).user._id);
  }

  @Roles()
  @Patch()
  @ApiBody({ schema: openApiRef('ProfileInput') })
  @Answers('Profile')
  update(
    @Req() req: Request,
    @Body(new ZodValidationPipe(profileInputSchema)) input: ProfileInput,
  ) {
    return this.users.updateProfile((req as any).user._id, input);
  }

  /** The own birth date and who is told (S10.180): not in the profile, which the staff reads too. */
  @Roles()
  @Get('birthday')
  @Answers('Birthday')
  birthday(@Req() req: Request) {
    return this.users.birthdayOf((req as any).user._id);
  }

  @Roles()
  @Put('birthday')
  @ApiBody({ schema: openApiRef('BirthdayInput') })
  @Answers('Birthday')
  setBirthday(
    @Req() req: Request,
    @Body(new ZodValidationPipe(birthdayInputSchema)) input: BirthdayInput,
  ) {
    return this.users.setBirthday((req as any).user._id, input);
  }

  /** Whole on the site, or only its first letter (S10.168). */
  @Roles()
  @Put('surname')
  @ApiBody({ schema: openApiRef('SurnameInput') })
  @Answers('Profile')
  setSurname(
    @Req() req: Request,
    @Body(new ZodValidationPipe(surnameInputSchema)) input: SurnameInput,
  ) {
    return this.users.setHidden(
      (req as any).user._id,
      'surnameHidden',
      input.hidden,
    );
  }

  /** Shown on the site, or not at all (S10.218). */
  @Roles()
  @Put('nickname')
  @ApiBody({ schema: openApiRef('NicknameInput') })
  @Answers('Profile')
  setNickname(
    @Req() req: Request,
    @Body(new ZodValidationPipe(nicknameInputSchema)) input: NicknameInput,
  ) {
    return this.users.setHidden(
      (req as any).user._id,
      'nicknameHidden',
      input.hidden,
    );
  }

  /** How the pages open for the person (S10.169); they come back with the session. */
  @Roles()
  @Patch('preferences')
  @ApiBody({ schema: openApiRef('PreferencesInput') })
  @Answers('Preferences')
  updatePreferences(
    @Req() req: Request,
    @Body(new ZodValidationPipe(preferencesInputSchema))
    input: PreferencesInput,
  ) {
    return this.users.updatePreferences((req as any).user._id, input);
  }

  /**
   * The person leaves (S8.20): the account is anonymized as in S8.4, every
   * session ends, the comments stay under "Former user". An administrator
   * passes the role on first, so the league is never left without one.
   */
  @Roles()
  @Delete()
  @Answers({ type: 'object', properties: { deleted: { type: 'boolean' } } })
  async leave(@Req() req: Request) {
    const user = (req as any).user;
    if ((user.roles ?? []).includes('ADMIN')) {
      throw new BadRequestException(refusal('ADMIN_LEAVES'));
    }
    await this.users.anonymize(String(user._id), actorOf(req));
    return { deleted: true };
  }
}
