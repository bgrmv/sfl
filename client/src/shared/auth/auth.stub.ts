import { hasAtLeast, type RankedRole } from '@sfl/domain';
import { computed, signal } from '@angular/core';
import { PERMISSIONS, type PermissionKey } from '@sfl/schemas';

/**
 * A stand-in for `AuthService` in specs: the role checks follow the ladder of
 * `@sfl/domain` and `can` the default thresholds of the catalog, as the server
 * answers before the owner moves any. `null` roles: nobody is signed in.
 */
export function authStub(
  roles: string[] | null,
  user: Record<string, unknown> = {},
) {
  const current = signal(
    roles
      ? { id: 'me', email: 'me@gmail.test', name: '', ...user, roles }
      : null,
  );
  const atLeast = (role: RankedRole) =>
    hasAtLeast(current()?.roles ?? [], role);
  return {
    user: current,
    isAdmin: computed(() => current()?.roles.includes('ADMIN') ?? false),
    isModerator: computed(() => atLeast('MODERATOR')),
    isEditor: computed(() => atLeast('EDITOR')),
    atLeast,
    can: (key: PermissionKey) => atLeast(PERMISSIONS[key].min),
    permissionsReady: () => Promise.resolve(),
  };
}
