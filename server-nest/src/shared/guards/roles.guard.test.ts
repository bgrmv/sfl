import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';

import type { PermissionsService } from '../../entities/permissions/permissions.service';
import { EnumRole } from '../../entities/roles/constants';
import { CAN_KEY } from '../decorators/can.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

const guard = (
  required: EnumRole[] | undefined,
  isPublic = false,
  actions?: string[],
  allows: boolean | string = false,
) =>
  new RolesGuard(
    {
      getAllAndOverride: (key: string) =>
        key === IS_PUBLIC_KEY
          ? isPublic
          : key === ROLES_KEY
            ? required
            : key === CAN_KEY
              ? actions
              : undefined,
    } as unknown as Reflector,
    {
      allows: async (_roles: string[], key: string) =>
        typeof allows === 'string' ? key === allows : allows,
    } as unknown as PermissionsService,
  );

const as = (roles?: string[]) =>
  ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({
      getRequest: () => (roles ? { user: { roles } } : {}),
    }),
  }) as unknown as ExecutionContext;

describe('RolesGuard: a higher role has the rights of a lower one (S8.24)', () => {
  it('a route without @Roles or @Can is for the admin only', async () => {
    expect(await guard(undefined).canActivate(as(['ADMIN']))).toBe(true);
    await expect(
      guard(undefined).canActivate(as(['MODERATOR'])),
    ).rejects.toThrow(ForbiddenException);
  });

  it('a moderator route lets the admin in, not a user', async () => {
    const g = guard([EnumRole.Moderator]);
    expect(await g.canActivate(as(['MODERATOR']))).toBe(true);
    expect(await g.canActivate(as(['ADMIN']))).toBe(true);
    await expect(g.canActivate(as(['USER']))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('@Roles() without a role is any signed-in person, @Public anyone', async () => {
    expect(await guard([]).canActivate(as(['USER']))).toBe(true);
    expect(await guard(undefined, true).canActivate(as())).toBe(true);
  });

  it('@Can asks the threshold of the action (S8.28)', async () => {
    expect(
      await guard(undefined, false, ['games.edit'], true).canActivate(
        as(['EDITOR']),
      ),
    ).toBe(true);
    await expect(
      guard(undefined, false, ['games.edit'], false).canActivate(as(['ADMIN'])),
    ).rejects.toThrow(ForbiddenException);
  });

  it('@Can with two actions lets in who has one of them (S10.158)', async () => {
    const either = ['games.confirm', 'games.edit'];
    expect(
      await guard(undefined, false, either, 'games.edit').canActivate(
        as(['EDITOR']),
      ),
    ).toBe(true);
    await expect(
      guard(undefined, false, either, 'users.manage').canActivate(
        as(['EDITOR']),
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
