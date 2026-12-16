import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { AuthService } from '../../entities/auth/auth.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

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
      // Public routes stay open, but a valid token still identifies the caller,
      // so that an ADMIN gets full data (S8.10). A bad token is not an error here.
      if (await this.authenticate(req).catch(() => false)) {
        await this.refuseBlocked(req);
      }
      return true;
    }

    if (await this.authenticate(req)) {
      await this.refuseBlocked(req);
      return true;
    }

    throw new UnauthorizedException();
  }

  /**
   * An access token lives 15 minutes and is checked without the database; a
   * change in the name of a blocked person is refused at once all the same
   * (S8.21). Reads are not checked: they cost a query each and change nothing.
   */
  private async refuseBlocked(req: Request): Promise<void> {
    // Signing out stays possible: it only ends the session
    if (!WRITES.has(req.method) || req.path.endsWith('/auth/sign-out')) return;
    if (await this.authService.isBlocked((req as any).user._id)) {
      throw new ForbiddenException('The account is blocked');
    }
  }

  /**
   * Puts the claims of a valid access token into the request. Only the
   * `Authorization: Bearer` header counts: the refresh cookie opens nothing
   * but `POST /auth/refresh` and `POST /auth/sign-out`, so a foreign site
   * cannot act with it (CSRF) and a stolen cookie alone is not a session.
   */
  private async authenticate(req: Request): Promise<boolean> {
    const authHeader = req.headers.authorization;
    const accessToken = authHeader && authHeader.split(' ')[1];
    if (!accessToken) {
      return false;
    }

    const claims = await this.authService.verifyAccessToken(accessToken);
    if (!claims) {
      return false;
    }

    (req as any).user = claims;
    return true;
  }
}
