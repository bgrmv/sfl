import { describe, expect, it } from 'vitest';
import { gameName } from './game-name';

describe('gameName', () => {
  it('names a league game by its number and a friendly one without it', () => {
    expect(gameName(5)).toBe('Game 5');
    expect(gameName(20261231)).toBe('Friendly game');
  });
});
