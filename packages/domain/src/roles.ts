/**
 * The hierarchy of roles (docs/roles.md, ADR 0029): a higher role has the
 * rights of every lower one. The database keeps only the names of roles;
 * the order lives here, so dev and prod cannot disagree about it.
 */
export const ROLE_RANK = { USER: 1, MODERATOR: 2, ADMIN: 3 } as const;

export type RankedRole = keyof typeof ROLE_RANK;

const TOP = Math.max(...Object.values(ROLE_RANK));

const rankOfOne = (role: string): number =>
  (ROLE_RANK as Record<string, number>)[role] ?? 0;

export const isRankedRole = (role: string): role is RankedRole =>
  rankOfOne(role) > 0;

/** The highest rank of the roles; 0 for a guest and for roles out of the hierarchy. */
export function rankOf(roles: readonly string[]): number {
  return Math.max(0, ...roles.map(rankOfOne));
}

/** The roles reach `role` or a higher one. */
export function hasAtLeast(roles: readonly string[], role: RankedRole): boolean {
  return rankOf(roles) >= ROLE_RANK[role];
}

export type RoleChangeRefusal =
  | 'unknown'
  | 'own-admin'
  | 'target-not-below'
  | 'above-own';

/**
 * May `actor` change the roles of a person from `target` to `next`? Below the
 * top, one touches only people of a lower rank and gives or takes only roles
 * below the own; the top role (ADMIN) gives any, but nobody takes it from
 * himself. "One admin stays" needs the database and is checked by the caller.
 */
export function roleChangeRefusal(change: {
  actor: readonly string[];
  target: readonly string[];
  next: readonly string[];
  self: boolean;
}): RoleChangeRefusal | null {
  const { actor, target, next, self } = change;
  if (next.some(role => !isRankedRole(role))) return 'unknown';

  const own = rankOf(actor);
  const touched = [
    ...next.filter(role => !target.includes(role)),
    ...target.filter(role => isRankedRole(role) && !next.includes(role)),
  ];

  if (own === TOP) {
    const losesTop = target.includes('ADMIN') && !next.includes('ADMIN');
    return self && losesTop ? 'own-admin' : null;
  }
  if (!touched.length) return null;
  if (self || rankOf(target) >= own) return 'target-not-below';
  if (touched.some(role => rankOfOne(role) >= own)) return 'above-own';
  return null;
}
