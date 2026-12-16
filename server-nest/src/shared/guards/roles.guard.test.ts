import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';

import { EnumRole } from '../../entities/roles/constants';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

const guard = (required: EnumRole[] | undefined, isPublic = false) =>
  new RolesGuard({
    getAllAndOverride: (key: string) =>
      key === IS_PUBLIC_KEY
        ? isPublic
        : key === ROLES_KEY
          ? required
          : undefined,
  } as unknown as Reflector);

const as = (roles?: string[]) =>
  ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({
      getRequest: () => (roles ? { user: { roles } } : {}),
    }),
  }) as unknown as ExecutionContext;

describe('RolesGuard: a higher role has the rights of a lower one (S8.24)', () => {
  it('a route without @Roles is for the admin only', () => {
    expect(guard(undefined).canActivate(as(['ADMIN']))).toBe(true);
    expect(() => guard(undefined).canActivate(as(['MODERATOR']))).toThrow(
      ForbiddenException,
    );
  });

  it('a moderator route lets the admin in, not a user', () => {
    const g = guard([EnumRole.Moderator]);
    expect(g.canActivate(as(['MODERATOR']))).toBe(true);
    expect(g.canActivate(as(['ADMIN']))).toBe(true);
    expect(() => g.canActivate(as(['USER']))).toThrow(ForbiddenException);
    expect(() => g.canActivate(as(['QA']))).toThrow(ForbiddenException);
  });

  it('@Roles() is any signed-in person, @Public() is anyone', () => {
    expect(guard([]).canActivate(as([]))).toBe(true);
    expect(guard(undefined, true).canActivate(as())).toBe(true);
  });
});
