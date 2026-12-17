import { hasAtLeast, type RankedRole } from '@sfl/domain';
import { computed, signal } from '@angular/core';

/**
 * A stand-in for `AuthService` in specs: the role checks follow the ladder of
 * `@sfl/domain` as the real service does. `null` roles: nobody is signed in.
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
  };
}
