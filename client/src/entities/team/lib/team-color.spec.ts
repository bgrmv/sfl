import { describe, expect, it } from 'vitest';
import { teamColorVar } from './team-color';

describe('teamColorVar: the colour belongs to the team (GLOSSARY: Команда)', () => {
  it('yellow stays yellow and red stays red, whatever the place', () => {
    expect(teamColorVar('YELLOW', 1)).toBe('var(--sfl-bmw)');
    expect(teamColorVar('RED', 0)).toBe('var(--sfl-honda)');
  });

  it('the old WHITE of BMW is yellow', () => {
    expect(teamColorVar('WHITE', 1)).toBe('var(--sfl-bmw)');
  });

  it('a team without a colour falls back to its place', () => {
    expect(teamColorVar(undefined, 0)).toBe('var(--sfl-bmw)');
    expect(teamColorVar(null, 1)).toBe('var(--sfl-honda)');
  });
});
