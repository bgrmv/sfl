import {
  accountActionRefusal,
  roleChangeRefusal,
  type AccountAction,
} from '@sfl/domain';
import {
  ASSIGNABLE_ROLES,
  type AdminUser,
  type AssignableRole,
  type PermissionKey,
} from '@sfl/schemas';

export interface AccountRights {
  /** Name, surname, nickname (`users.edit`). */
  edit: boolean;
  /** The Google address. */
  email: boolean;
  block: boolean;
  /** Unlinking Google (`users.unlink`). */
  unlink: boolean;
  /** The archive and "passed away" (`users.state`, S8.32). */
  state: boolean;
  /** The roles that may be given; empty: the role is not changed here. */
  roles: AssignableRole[];
  /** Why parts of the profile are closed: the own profile, or a person not below. */
  readOnly: 'self' | 'above' | null;
}

/**
 * What the profile of an account lets the signed-in person do: the action must be
 * open to the person (`can`, the thresholds of S8.28) and the account below the
 * own rank (`@sfl/domain`, ADR 0030). The server checks both again; this only
 * hides what it would refuse.
 */
export function accountRights(change: {
  actor: readonly string[];
  target: readonly string[];
  self: boolean;
  can: (key: PermissionKey) => boolean;
}): AccountRights {
  const { actor, target, self, can } = change;
  const may = (action: AccountAction) =>
    accountActionRefusal({ actor, target, action, self }) === null;
  const editor = can('users.edit');
  const moderator = can('users.roles');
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
    state: can('users.state') && may('state'),
    unlink: can('users.unlink') && may('unlink-google'),
    roles,
    readOnly: self ? 'self' : may('edit') ? null : 'above',
  };
}

/** A closed account in words (S8.32); an open or a blocked one has its own signs. */
export const STATE_LABEL: Readonly<Record<AdminUser['state'], string>> = {
  active: '',
  blocked: '',
  archived: 'In the archive',
  deceased: 'Passed away',
};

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
