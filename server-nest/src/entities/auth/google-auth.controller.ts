import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UsePipes,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBody, ApiResponse, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { addDays } from 'date-fns';
import type { Request, Response } from 'express';
import {
  openApiRef,
  invitationInputSchema,
  registrationInputSchema,
} from '@sfl/schemas';
import type { RegistrationInput } from '@sfl/schemas';
import { Public } from 'src/shared/decorators/public.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { refreshCookieOptions } from './auth.cookies';
import {
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_MS,
  REGISTRATION_COOKIE,
  REGISTRATION_TTL_MS,
} from './auth.constants';
import { GoogleAuthService } from './google-auth.service';
import { clientUrl, InvitationsService } from './invitations.service';
import { RegistrationService } from './registration.service';
import { actorOf } from '../users/users.service';
import { Can } from '../../shared/decorators/can.decorator';

/** Links for connecting an account to a player, and the sign-in with Google (S8.13, ADR 0021). */
@ApiBearerAuth()
@Controller('auth')
@ApiTags('auth')
export class GoogleAuthController {
  constructor(
    private config: ConfigService,
    private invitations: InvitationsService,
    private google: GoogleAuthService,
    private registrations: RegistrationService,
  ) {}

  // ADMIN only: a route without a decorator is closed by default (ADR 0006)
  @Can('players.edit')
  @Post('invitations')
  @UsePipes(new ZodValidationPipe(invitationInputSchema))
  @ApiBody({ schema: openApiRef('InvitationInput') })
  @Answers('Invitation')
  create(@Req() req: Request, @Body() { playerId }: { playerId: string }) {
    return this.invitations.create(playerId, actorOf(req));
  }

  @Can('players.edit')
  @Get('invitations')
  @Answers('InvitationList')
  list() {
    return this.invitations.list();
  }

  @Can('players.edit')
  @Delete('invitations/:id')
  @Answers(null)
  async revoke(@Param('id') id: string) {
    await this.invitations.revoke(id);
  }

  /** The page of the link asks this; an unknown, spent, expired and revoked link answer alike. */
  @Public()
  @Get('invitations/:token')
  @Answers('InvitationPreview')
  preview(@Param('token') token: string) {
    return this.invitations.preview(token);
  }

  @Public()
  @Get('google/start')
  @ApiResponse({ status: 302, description: 'To the sign-in page of Google' })
  async start(@Res() res: Response, @Query('invitation') invitation?: string) {
    const { state, url } = await this.google.start(invitation);

    // Lax, not Strict: the return from Google is a navigation from another site
    res.cookie(OAUTH_STATE_COOKIE, state, {
      ...this.stateCookieOptions(),
      maxAge: OAUTH_STATE_TTL_MS,
    });
    res.redirect(302, url);
  }

  @Public()
  @Get('google/callback')
  @ApiResponse({
    status: 302,
    description: 'Back to the site: signed in, to the registration, or refused',
  })
  async callback(
    @Req() req: Request,
    @Res() res: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
    @Query('error') error?: string,
  ) {
    const outcome = await this.google.finish({
      code: typeof code === 'string' ? code : undefined,
      state: typeof state === 'string' ? state : undefined,
      error: typeof error === 'string' ? error : undefined,
      cookieState: (req.cookies as any)?.[OAUTH_STATE_COOKIE],
    });
    res.clearCookie(OAUTH_STATE_COOKIE, this.stateCookieOptions());

    if (!outcome) {
      return res.redirect(302, `${clientUrl(this.config)}/connect/failed`);
    }
    if (outcome.kind === 'register') {
      // The token stays in a cookie, never in the address (S8.20)
      res.cookie(REGISTRATION_COOKIE, outcome.token, {
        ...this.cookieOptions('/rest/auth/registration'),
        maxAge: REGISTRATION_TTL_MS,
      });
      return res.redirect(302, `${clientUrl(this.config)}/register`);
    }
    this.setSession(res, outcome.refreshToken);
    // The page asks `POST /auth/refresh` for the access token: it is never put in an address
    res.redirect(302, `${clientUrl(this.config)}/connected`);
  }

  /** Is registration open, and what Google suggested for the registration of this browser (S8.20). */
  @Public()
  @Get('registration')
  @Answers('RegistrationStatus')
  registration(@Req() req: Request) {
    return this.registrations.status(
      (req.cookies as any)?.[REGISTRATION_COOKIE],
    );
  }

  /** The registration form: a USER is made and signed in (S8.20); limited by `sign-in-ip`. */
  @Public()
  @Post('registration')
  @ApiBody({ schema: openApiRef('RegistrationInput') })
  @Answers({ type: 'object', properties: { registered: { type: 'boolean' } } })
  async register(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(registrationInputSchema))
    input: RegistrationInput,
  ) {
    const session = await this.registrations.complete(
      (req.cookies as any)?.[REGISTRATION_COOKIE],
      input,
    );
    res.clearCookie(
      REGISTRATION_COOKIE,
      this.cookieOptions('/rest/auth/registration'),
    );
    this.setSession(res, session.refreshToken);
    return { registered: true };
  }

  private setSession(res: Response, refreshToken: string) {
    res.cookie('refreshToken', refreshToken, {
      ...refreshCookieOptions(this.config),
      expires: addDays(new Date(), 1),
    });
  }

  private stateCookieOptions() {
    return this.cookieOptions('/rest/auth/google');
  }

  private cookieOptions(path: string) {
    const stage = this.config.get<string>('STAGE');
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: stage !== 'development' && stage !== 'test',
      path,
    } as const;
  }
}
