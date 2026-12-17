import { hasAtLeast } from '@sfl/domain';
import { PERMISSIONS, type PermissionKey } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { accountRights } from './account-rights';

/** With the default thresholds of the catalog. */
const rights = (actor: string[], target: string[], self = false) =>
  accountRights({
    actor,
    target,
    self,
    can: (key: PermissionKey) => hasAtLeast(actor, PERMISSIONS[key].min),
  });

describe('accountRights: what the profile lets one do (ADR 0030, S10.96)', () => {
  it('the admin does everything to another person, the own role included', () => {
    expect(rights(['ADMIN'], ['ADMIN'])).toMatchObject({
      edit: true,
      email: true,
      block: true,
      unlink: true,
      readOnly: null,
      roles: ['ADMIN', 'EDITOR', 'MODERATOR', 'USER'],
    });
  });

  it('an editor edits a person below and gives only roles below his own', () => {
    expect(rights(['EDITOR'], ['USER'])).toMatchObject({
      edit: true,
      email: true,
      block: true,
      unlink: false,
      roles: ['MODERATOR', 'USER'],
    });
  });

  it('a moderator gives a role and blocks, but does not edit the card', () => {
    expect(rights(['MODERATOR'], ['USER'])).toMatchObject({
      edit: false,
      email: false,
      block: true,
      roles: ['USER'],
    });
  });

  it('a person at the own level or above is only looked at', () => {
    const r = rights(['EDITOR'], ['ADMIN']);
    expect(r).toMatchObject({
      edit: false,
      email: false,
      block: false,
      roles: [],
    });
    expect(r.readOnly).toBe('above');
  });

  it('the own profile: the name yes; the address, the role and blocking no', () => {
    const r = rights(['ADMIN'], ['ADMIN'], true);
    expect(r).toMatchObject({
      edit: true,
      email: false,
      block: false,
      unlink: false,
      roles: [],
    });
    expect(r.readOnly).toBe('self');
  });

  it('a threshold moved by the owner changes what the profile offers (S8.28)', () => {
    const r = accountRights({
      actor: ['EDITOR'],
      target: ['USER'],
      self: false,
      can: key => key !== 'users.edit',
    });
    expect(r).toMatchObject({ edit: false, email: false, block: true });
  });
});
