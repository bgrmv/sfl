import { SetMetadata } from '@nestjs/common';
import type { PermissionKey } from '@sfl/schemas';

export const CAN_KEY = 'permission';

/**
 * The action a route performs (S8.28, ADR 0030): the route is open from the
 * threshold of the action, which the owner moves on the page Roles and
 * permissions. A route without `@Can`, `@Roles()` or `@Public()` stays ADMIN only.
 * With several actions it is enough to have one of them.
 */
export const Can = (...keys: [PermissionKey, ...PermissionKey[]]) =>
  SetMetadata(CAN_KEY, keys);
