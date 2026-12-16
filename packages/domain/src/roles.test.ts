import { describe, expect, it } from 'vitest';

import { hasAtLeast, rankOf, roleChangeRefusal } from './roles.js';

describe('role hierarchy: ADMIN > MODERATOR > USER (docs/roles.md)', () => {
  it('the rank of a person is the highest of the roles, a guest has none', () => {
    expect(rankOf([])).toBe(0);
    expect(rankOf(['USER'])).toBeLessThan(rankOf(['MODERATOR']));
    expect(rankOf(['MODERATOR'])).toBeLessThan(rankOf(['ADMIN']));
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
