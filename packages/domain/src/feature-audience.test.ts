import { FEATURE_AUDIENCES } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { isInAudience } from './feature-audience.js';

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
  it('goes from nobody down the ladder of roles to everyone', () => {
    expect(FEATURE_AUDIENCES).toEqual([
      'NOBODY',
      'ADMIN',
      'EDITOR',
      'MODERATOR',
      'USER',
      'EVERYONE',
    ]);
  });

  it('each step adds the next role, only EVERYONE has the guest', () => {
    expect(seenBy('NOBODY')).toEqual([]);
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
