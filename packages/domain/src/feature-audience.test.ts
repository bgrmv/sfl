import { FEATURE_AUDIENCES } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { isInAudience, isLongActive } from './feature-audience.js';

const people = {
  guest: [],
  user: ['USER'],
  moderator: ['MODERATOR'],
  editor: ['EDITOR'],
  admin: ['ADMIN'],
};
const seenBy = (audience: (typeof FEATURE_AUDIENCES)[number]) =>
  Object.entries(people)
    .filter(([, roles]) => isInAudience(roles, audience))
    .map(([name]) => name);

describe('the audience of a feature flag (S8.29)', () => {
  it('goes from the admin down the ladder of roles to everyone', () => {
    expect(FEATURE_AUDIENCES).toEqual([
      'ADMIN',
      'EDITOR',
      'MODERATOR',
      'USER',
      'EVERYONE',
    ]);
  });

  it('each step adds the next role, only EVERYONE has the guest', () => {
    expect(seenBy('ADMIN')).toEqual(['admin']);
    expect(seenBy('EDITOR')).toEqual(['editor', 'admin']);
    expect(seenBy('MODERATOR')).toEqual(['moderator', 'editor', 'admin']);
    expect(seenBy('USER')).toEqual(['user', 'moderator', 'editor', 'admin']);
    expect(seenBy('EVERYONE')).toEqual(Object.keys(people));
  });

  it('a role out of the ladder counts as a guest', () => {
    expect(isInAudience(['CAPTAIN'], 'USER')).toBe(false);
    expect(isInAudience(['CAPTAIN'], 'EVERYONE')).toBe(true);
  });
});

describe('a flag that has been on for long (S10.171)', () => {
  const now = new Date('2027-03-25T12:00:00Z');
  const flag = {
    enabled: true,
    audience: 'EVERYONE',
    changedAt: '2026-12-25T12:00:00Z',
  } as const;

  it('counts three months from the last change', () => {
    expect(isLongActive(flag, now)).toBe(true);
    expect(
      isLongActive({ ...flag, changedAt: '2026-12-25T12:00:01Z' }, now),
    ).toBe(false);
  });

  it('is only for a feature that everyone sees', () => {
    expect(isLongActive({ ...flag, enabled: false }, now)).toBe(false);
    expect(isLongActive({ ...flag, audience: 'USER' }, now)).toBe(false);
    expect(isLongActive({ ...flag, changedAt: null }, now)).toBe(false);
  });
});
