import { describe, expect, it } from 'vitest';
import { accountStateOf, maySignIn } from './account-state.js';
import { accountActionRefusal } from './roles.js';

// GLOSSARY: «Состояние учётной записи» (S8.32)
const at = new Date('2026-12-25T10:00:00Z');

describe('the state of an account (S8.32)', () => {
  it('no date at all: active, the only state that signs in', () => {
    expect(accountStateOf({})).toBe('active');
    expect(
      accountStateOf({ blockedAt: null, archivedAt: null, deceasedAt: null }),
    ).toBe('active');
    expect(maySignIn({})).toBe(true);
  });

  it('each date closes the sign-in', () => {
    expect(accountStateOf({ blockedAt: at })).toBe('blocked');
    expect(accountStateOf({ archivedAt: at })).toBe('archived');
    expect(accountStateOf({ deceasedAt: at })).toBe('deceased');
    expect(maySignIn({ blockedAt: at })).toBe(false);
    expect(maySignIn({ archivedAt: at })).toBe(false);
    expect(maySignIn({ deceasedAt: at })).toBe(false);
  });

  it('a block stays under the other states: deceased, then archived, then blocked', () => {
    expect(accountStateOf({ blockedAt: at, archivedAt: at })).toBe('archived');
    expect(accountStateOf({ blockedAt: at, deceasedAt: at })).toBe('deceased');
  });

  it('nobody changes the own state, not even an admin', () => {
    const change = { target: ['USER'], action: 'state' as const };
    expect(
      accountActionRefusal({ ...change, actor: ['ADMIN'], self: true }),
    ).toBe('self');
    expect(
      accountActionRefusal({ ...change, actor: ['ADMIN'], self: false }),
    ).toBeNull();
  });
});
