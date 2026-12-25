/**
 * The state of an account (GLOSSARY: «Состояние учётной записи», S8.32). Nobody is deleted
 * from the league: a person who left, or died, stays in the games and the statistics.
 */
export type AccountState = 'active' | 'blocked' | 'archived' | 'deceased';

/** When the account got each state; none of them: active. */
export interface AccountStateDates {
  blockedAt?: Date | string | null;
  archivedAt?: Date | string | null;
  deceasedAt?: Date | string | null;
}

/** A block stays under the other two: it is back when they are taken away. */
export function accountStateOf(account: AccountStateDates): AccountState {
  if (account.deceasedAt) return 'deceased';
  if (account.archivedAt) return 'archived';
  if (account.blockedAt) return 'blocked';
  return 'active';
}

/** Only an active account signs in and acts. */
export const maySignIn = (account: AccountStateDates): boolean =>
  accountStateOf(account) === 'active';
