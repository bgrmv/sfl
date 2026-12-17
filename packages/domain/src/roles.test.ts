import { describe, expect, it } from 'vitest';

import {
  accountActionRefusal,
  hasAtLeast,
  rankOf,
  roleChangeRefusal,
} from './roles.js';

describe('role hierarchy: ADMIN > EDITOR > MODERATOR > USER (docs/roles.md, ADR 0030)', () => {
  it('the rank of a person is the highest of the roles, a guest has none', () => {
    expect(rankOf([])).toBe(0);
    expect(rankOf(['USER'])).toBeLessThan(rankOf(['MODERATOR']));
    expect(rankOf(['MODERATOR'])).toBeLessThan(rankOf(['EDITOR']));
    expect(rankOf(['EDITOR'])).toBeLessThan(rankOf(['ADMIN']));
    expect(rankOf(['USER', 'ADMIN'])).toBe(rankOf(['ADMIN']));
  });

  it('roles out of the hierarchy (QA, TEST) give no rank', () => {
    expect(rankOf(['QA', 'TEST'])).toBe(0);
  });

  it('a higher role has the rights of a lower one', () => {
    expect(hasAtLeast(['ADMIN'], 'MODERATOR')).toBe(true);
    expect(hasAtLeast(['ADMIN'], 'USER')).toBe(true);
    expect(hasAtLeast(['MODERATOR'], 'MODERATOR')).toBe(true);
    expect(hasAtLeast(['MODERATOR'], 'ADMIN')).toBe(false);
    expect(hasAtLeast(['USER'], 'MODERATOR')).toBe(false);
    // The Editor enters the data of the league and checks too; the Moderator only checks
    expect(hasAtLeast(['EDITOR'], 'MODERATOR')).toBe(true);
    expect(hasAtLeast(['MODERATOR'], 'EDITOR')).toBe(false);
    expect(hasAtLeast(['EDITOR'], 'ADMIN')).toBe(false);
    expect(hasAtLeast([], 'USER')).toBe(false);
  });
});

describe('roleChangeRefusal: who gives which role', () => {
  const change = (
    actor: string[],
    target: string[],
    next: string[],
    self = false,
  ) => roleChangeRefusal({ actor, target, next, self });

  it('the admin gives and takes any role, the admin role too', () => {
    expect(change(['ADMIN'], [], ['MODERATOR'])).toBeNull();
    expect(change(['ADMIN'], ['USER'], ['ADMIN'])).toBeNull();
    expect(change(['ADMIN'], ['ADMIN'], ['USER'])).toBeNull();
  });

  it('nobody takes the admin role from himself', () => {
    expect(change(['ADMIN'], ['ADMIN'], ['MODERATOR'], true)).toBe('own-admin');
    expect(change(['ADMIN'], ['ADMIN'], ['ADMIN', 'USER'], true)).toBeNull();
  });

  it('below the top, one gives only roles below the own', () => {
    expect(change(['MODERATOR'], [], ['USER'])).toBeNull();
    expect(change(['MODERATOR'], [], ['MODERATOR'])).toBe('above-own');
    expect(change(['MODERATOR'], ['USER'], ['ADMIN'])).toBe('above-own');
  });

  it('below the top, one does not touch a person of the same or a higher rank', () => {
    expect(change(['MODERATOR'], ['MODERATOR'], ['USER'])).toBe(
      'target-not-below',
    );
    expect(change(['MODERATOR'], ['ADMIN'], [])).toBe('target-not-below');
    expect(change(['MODERATOR'], ['MODERATOR'], [], true)).toBe(
      'target-not-below',
    );
  });

  it('the Editor gives Moderator and User, not the own role and not Admin', () => {
    expect(change(['EDITOR'], ['USER'], ['MODERATOR'])).toBeNull();
    expect(change(['EDITOR'], ['MODERATOR'], ['USER'])).toBeNull();
    expect(change(['EDITOR'], ['USER'], ['EDITOR'])).toBe('above-own');
    expect(change(['EDITOR'], ['USER'], ['ADMIN'])).toBe('above-own');
    expect(change(['EDITOR'], ['EDITOR'], ['USER'])).toBe('target-not-below');
  });

  it('a user or a guest gives nothing', () => {
    expect(change(['USER'], [], ['USER'])).toBe('above-own');
    expect(change([], [], ['USER'])).toBe('target-not-below');
  });

  it('a role out of the hierarchy is refused, not dropped', () => {
    expect(change(['ADMIN'], [], ['QA'])).toBe('unknown');
  });

  it('keeping the roles as they are is no change', () => {
    expect(change(['MODERATOR'], ['USER'], ['USER'])).toBeNull();
  });
});

describe('accountActionRefusal: who may touch an account (OWASP A01)', () => {
  const act = (
    actor: string[],
    target: string[],
    action: Parameters<typeof accountActionRefusal>[0]['action'],
    self = false,
  ) => accountActionRefusal({ actor, target, action, self });

  it('an admin acts on any account, another admin too', () => {
    for (const action of [
      'edit',
      'email',
      'block',
      'unblock',
      'unlink-google',
    ] as const)
      expect(act(['ADMIN'], ['ADMIN'], action), action).toBeNull();
  });

  it('below the top, nobody touches the account of a person of the same or a higher rank', () => {
    // The escalation: put the own Google address on the account of an admin and sign in as him
    expect(act(['MODERATOR'], ['ADMIN'], 'email')).toBe('target-not-below');
    expect(act(['MODERATOR'], ['MODERATOR'], 'edit')).toBe('target-not-below');
    expect(act(['MODERATOR'], ['ADMIN'], 'block')).toBe('target-not-below');
    expect(act(['MODERATOR'], ['ADMIN'], 'unlink-google')).toBe(
      'target-not-below',
    );
  });

  it('the Editor does not touch the account of an Admin or of another Editor', () => {
    expect(act(['EDITOR'], ['ADMIN'], 'email')).toBe('target-not-below');
    expect(act(['EDITOR'], ['EDITOR'], 'edit')).toBe('target-not-below');
    expect(act(['EDITOR'], ['MODERATOR'], 'email')).toBeNull();
  });

  it('below the top, the account of a person below is open', () => {
    expect(act(['MODERATOR'], ['USER'], 'email')).toBeNull();
    expect(act(['MODERATOR'], [], 'block')).toBeNull();
  });

  it('a guest touches no account; a user never touches the account of another user', () => {
    // Whether a role may edit accounts at all is the permission of the route
    expect(act([], [], 'edit')).toBe('target-not-below');
    expect(act(['USER'], ['USER'], 'edit')).toBe('target-not-below');
  });

  it('nobody changes the own address, blocks or unblocks himself, unlinks the own Google', () => {
    for (const action of [
      'email',
      'block',
      'unblock',
      'unlink-google',
    ] as const)
      expect(act(['ADMIN'], ['ADMIN'], action, true), action).toBe('self');
  });

  it('the own name in the card is not a risk', () => {
    expect(act(['ADMIN'], ['ADMIN'], 'edit', true)).toBeNull();
  });
});
