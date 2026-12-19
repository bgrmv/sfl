import { describe, expect, it } from 'vitest';
import { teamColorLabel, teamColorVar } from './team-color';

describe('teamColorVar: the colour belongs to the team (GLOSSARY: Команда)', () => {
  it('yellow stays yellow and red stays red, whatever the place', () => {
    expect(teamColorVar('YELLOW', 1)).toBe('var(--sfl-team-yellow)');
    expect(teamColorVar('RED', 0)).toBe('var(--sfl-team-red)');
  });

  it('the old WHITE of BMW is yellow', () => {
    expect(teamColorVar('WHITE', 1)).toBe('var(--sfl-team-yellow)');
  });

  it('a team without a colour falls back to its place', () => {
    expect(teamColorVar(undefined, 0)).toBe('var(--sfl-team-yellow)');
    expect(teamColorVar(null, 1)).toBe('var(--sfl-team-red)');
  });
});

describe('teamColorLabel: the team is called by its colour', () => {
  it('Yellow and Red, the old WHITE is Yellow, no colour goes by the place', () => {
    expect(teamColorLabel('YELLOW', 1)).toBe('Yellow');
    expect(teamColorLabel('RED', 0)).toBe('Red');
    expect(teamColorLabel('WHITE')).toBe('Yellow');
    expect(teamColorLabel(undefined, 1)).toBe('Red');
  });
});
