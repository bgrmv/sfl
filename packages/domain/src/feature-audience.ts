import type { FeatureAudience, FeatureAudienceRow } from '@sfl/schemas';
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
  return hasAtLeast(roles, audience);
}

/** After so long on for everyone a flag has done its work: its code can go. */
export const LONG_ACTIVE_MONTHS = 3;

/**
 * Has the feature been on for everyone, unchanged, for three months (S10.171)? One
 * open only to some roles is still on trial, however long it lasts.
 */
export function isLongActive(
  flag: Pick<FeatureAudienceRow, 'enabled' | 'audience' | 'changedAt'>,
  now: Date,
): boolean {
  if (!flag.enabled || flag.audience !== 'EVERYONE' || !flag.changedAt)
    return false;
  const edge = new Date(now);
  edge.setUTCMonth(edge.getUTCMonth() - LONG_ACTIVE_MONTHS);
  return new Date(flag.changedAt) <= edge;
}
