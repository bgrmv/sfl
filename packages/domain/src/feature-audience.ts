import type { FeatureAudience } from '@sfl/schemas';
import { hasAtLeast } from './roles.js';

/**
 * Is a person with these roles in the audience of a feature flag (S8.29)? The
 * audience is a step of the ladder of roles; a guest has no roles and is only in
 * EVERYONE. It decides what is shown, never what is allowed.
 */
export function isInAudience(
  roles: readonly string[],
  audience: FeatureAudience,
): boolean {
  if (audience === 'EVERYONE') return true;
  if (audience === 'NOBODY') return false;
  return hasAtLeast(roles, audience);
}
