import {
  accountActionRefusal,
  hasAtLeast,
  roleChangeRefusal,
  type AccountAction,
} from '@sfl/domain';
import { ASSIGNABLE_ROLES, type AssignableRole } from '@sfl/schemas';

export interface AccountRights {
  /** Name, surname, nickname: from the Editor up (docs/access-matrix.md). */
  edit: boolean;
  /** The Google address. */
  email: boolean;
  block: boolean;
  /** Unlinking Google is for the admin only. */
  unlink: boolean;
  /** The roles that may be given; empty: the role is not changed here. */
  roles: AssignableRole[];
  /** Why parts of the profile are closed: the own profile, or a person not below. */
  readOnly: 'self' | 'above' | null;
}

/**
 * What the profile of an account lets the signed-in person do. The same rules as
 * the server (`@sfl/domain`, ADR 0030): the server checks them again, this only
 * hides what it would refuse.
 */
export function accountRights(change: {
  actor: readonly string[];
  target: readonly string[];
  self: boolean;
}): AccountRights {
  const { actor, target, self } = change;
  const may = (action: AccountAction) =>
    accountActionRefusal({ actor, target, action, self }) === null;
  const editor = hasAtLeast(actor, 'EDITOR');
  const moderator = hasAtLeast(actor, 'MODERATOR');
  // Keeping a role as it is counts as no change in the domain: a person not below gets no list
  const roles =
    self || !may('edit')
      ? []
      : ASSIGNABLE_ROLES.filter(
          role =>
            moderator &&
            roleChangeRefusal({ actor, target, next: [role], self }) === null,
        );
  return {
    edit: editor && may('edit'),
    email: editor && may('email'),
    block: moderator && may('block'),
    unlink: hasAtLeast(actor, 'ADMIN') && may('unlink-google'),
    roles,
    readOnly: self ? 'self' : may('edit') ? null : 'above',
  };
}

/** The name of a role as people read it. */
export function roleLabel(role: string): string {
  return role.charAt(0) + role.slice(1).toLowerCase();
}

/** What a role may do, one line under the choice (GLOSSARY, «Роль»). */
export const ROLE_SUMMARY: Readonly<Record<AssignableRole | 'NONE', string>> = {
  ADMIN: 'Everything: roles, permissions, migrations and the log.',
  EDITOR: 'Enters the league data: games, players, accounts, the schedule.',
  MODERATOR: 'Checks: confirms and revokes games, comments, photos.',
  USER: 'A signed-in person: the own profile and comments.',
  NONE: 'The level of a guest: reads only what is public.',
};
