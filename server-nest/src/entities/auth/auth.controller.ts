import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBody, ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { addDays } from 'date-fns';
import type { Request, Response } from 'express';
import { Public } from 'src/shared/decorators/public.decorator';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { refreshCookieOptions } from './auth.cookies';
import { openApiRef, devSignInSchema } from '@sfl/schemas';
import type { DevSignInInput } from '@sfl/schemas';
import { AuthService } from './auth.service';
import { isDevelopment } from './dev-only';

@ApiBearerAuth()
@Controller('auth')
@ApiTags('auth')
export class AuthController {
  constructor(
    private configService: ConfigService,
    private authService: AuthService,
  ) {}

  @Roles() // any signed-in user
  @Get('whoami')
  @Answers('SessionUser')
  async whoami(@Req() req: Request) {
    // The token holds only the id and the roles; the rest is read here
    const user = await this.authService.getUser({ _id: (req as any).user._id });
    if (!user) {
      throw new UnauthorizedException();
    }

    return user;
  }

  /**
   * Development only (S8.19, ADR 0026): a session without Google, as the given
   * user or as the first administrator. In any other environment the route
   * answers 404, as if it did not exist.
   */
  @Public({ ignoreAccessToken: true })
  @Post('dev-sign-in')
  @ApiBody({ schema: openApiRef('DevSignInInput') })
  @Answers({ type: 'object', properties: { accessToken: { type: 'string' } } })
  async devSignIn(
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(devSignInSchema)) { userId }: DevSignInInput,
  ) {
    if (!isDevelopment(this.configService)) throw new NotFoundException();

    const { accessToken, refreshToken } = await this.authService.startSession(
      await this.authService.devSignInUser(userId),
    );
    res.cookie('refreshToken', refreshToken, {
      ...refreshCookieOptions(this.configService),
      expires: addDays(new Date(), 1),
    });

    return { accessToken };
  }

  /**
   * A new access token from the refresh cookie. This is the only route that
   * the cookie opens, with `POST /auth/sign-out`: the cookie is limited to
   * their path, and the client keeps the access token in memory only.
   */
  @Public({ ignoreAccessToken: true })
  @Post('refresh')
  @Answers({
    type: 'object',
    properties: {
      accessToken: { type: 'string' },
      user: openApiRef('SessionUser'),
    },
  })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = (req.cookies as any)?.refreshToken;
    const session = refreshToken
      ? await this.authService.refreshSession(refreshToken)
      : null;
    if (!session?.user) {
      throw new UnauthorizedException();
    }

    // Not for a token that was replaced a moment ago: the browser already has the new cookie
    if (session.refreshToken) {
      res.cookie('refreshToken', session.refreshToken, {
        ...refreshCookieOptions(this.configService),
        expires: addDays(new Date(), 1),
      });
    }

    return { accessToken: session.accessToken, user: session.user };
  }

  @Public({ ignoreAccessToken: true })
  @Post('sign-out')
  @ApiResponse({
    status: 200,
    description: 'sign out (reset tokens)',
  })
  @Answers({
    type: 'object',
    properties: { accessToken: { nullable: true, enum: [null] } },
  })
  async signOut(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Not only the cookie goes: the refresh token itself stops working (S8.12)
    const refreshToken = (req.cookies as any)?.refreshToken;
    if (refreshToken) {
      await this.authService.revokeSession(refreshToken);
    }

    res.cookie('refreshToken', null, {
      ...refreshCookieOptions(this.configService),
      expires: new Date(),
    });

    return { accessToken: null };
  }
}
