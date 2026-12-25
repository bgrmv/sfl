import { SetMetadata } from '@nestjs/common';
import type { PermissionKey } from '@sfl/schemas';

export const CAN_KEY = 'permission';

/**
 * The action a route performs (S8.28, ADR 0030): the route is open from the
 * threshold of the action, which the owner moves on the page Roles and
 * permissions. With several actions any of them opens it (S10.157). A route without `@Can`, `@Roles()` or `@Public()` stays ADMIN only.
 */
export const Can = (...keys: [PermissionKey, ...PermissionKey[]]) =>
  SetMetadata(CAN_KEY, keys);
