import { describe, expect, it } from 'vitest';
import { isNewcomer, NEWCOMER_GAMES } from './newcomer.js';

// GLOSSARY «Новичок»
const today = new Date('2026-12-25T12:00:00Z');

describe('isNewcomer (S10.46)', () => {
  it('from the first day until the fifth game is played', () => {
    expect(NEWCOMER_GAMES).toBe(5);
    expect(isNewcomer({ games: 0 }, today)).toBe(true);
    expect(isNewcomer({ games: 4 }, today)).toBe(true);
    expect(isNewcomer({ games: 5 }, today)).toBe(false);
  });

  it('a player of earlier years whose games are not entered yet is not new', () => {
    expect(isNewcomer({ games: 0, startYear: 2014 }, today)).toBe(false);
    expect(isNewcomer({ games: 2, startYear: 2025 }, today)).toBe(false);
  });

  it('the season S26/27 begins in 2026: both of its years are of a newcomer', () => {
    expect(isNewcomer({ games: 2, startYear: 2026 }, today)).toBe(true);
    const spring = new Date('2027-04-10T12:00:00Z');
    expect(isNewcomer({ games: 2, startYear: 2026 }, spring)).toBe(true);
    expect(isNewcomer({ games: 2, startYear: 2027 }, spring)).toBe(true);
  });
});
