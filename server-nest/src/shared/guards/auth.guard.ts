import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';

import { AuthService } from '../../entities/auth/auth.service';
import {
  IGNORES_ACCESS_TOKEN_KEY,
  IS_PUBLIC_KEY,
} from '../decorators/public.decorator';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const req = context.switchToHttp().getRequest<Request>();

    if (isPublic) {
      const ignoresToken = this.reflector.getAllAndOverride<boolean>(
        IGNORES_ACCESS_TOKEN_KEY,
        [context.getHandler(), context.getClass()],
      );
      if (ignoresToken) return true;
      // Public routes stay open without a token, and a valid token identifies the
      // caller, so that the staff get full data (S8.10). A bad token is 401: else
      // the answer is quietly cut and the client never renews it (S8.30).
      const auth = await this.authenticate(req);
      if (auth === 'invalid') this.refuseInvalid(context);
      return true;
    }

    const auth = await this.authenticate(req);
    if (auth === 'valid') return true;
    if (auth === 'invalid') this.refuseInvalid(context);
    throw new UnauthorizedException();
  }

  /** RFC 6750: a token that does not open anything is `invalid_token`. */
  private refuseInvalid(context: ExecutionContext): never {
    context
      .switchToHttp()
      .getResponse<Response>()
      .setHeader('WWW-Authenticate', 'Bearer error="invalid_token"');
    throw new UnauthorizedException();
  }

  /**
   * Puts the claims of a valid access token into the request; a token of an
   * account that was changed or blocked since is not valid (S13.2). Only the
   * `Authorization: Bearer` header counts: the refresh cookie opens nothing
   * but `POST /auth/refresh` and `POST /auth/sign-out`, so a foreign site
   * cannot act with it (CSRF) and a stolen cookie alone is not a session.
   */
  private async authenticate(
    req: Request,
  ): Promise<'none' | 'valid' | 'invalid'> {
    const authHeader = req.headers.authorization;
    const accessToken = authHeader && authHeader.split(' ')[1];
    if (!accessToken) {
      return 'none';
    }

    const claims = await this.authService.claimsOfAccessToken(accessToken);
    if (!claims) {
      return 'invalid';
    }

    (req as any).user = claims;
    return 'valid';
  }
}
