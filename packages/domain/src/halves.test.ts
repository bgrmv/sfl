// Halves (docs/specs/halves.md, S10.108): one half gives half the bonus of the
// role the player had in it; a draw gives +0.5 for the game, +0.25 a half.
import { describe, expect, it } from 'vitest';

import { positionBonus } from './game-metadata.js';
import {
  HALF_SHARE,
  HALVES_SINCE_SEASON,
  POSITIONAL_DRAW_POINTS,
  ROLE_BONUS,
  halfBonus,
} from './halves.js';
import { EnumPlayerPosition } from './metadata.js';

const {
  Goalkeeper: GK,
  Defender: DEF,
  Midfielder: MID,
  Forward: FWD,
} = EnumPlayerPosition;

describe('Halves: constants', () => {
  it('start with S26/27 and share a half of the game', () => {
    expect(HALVES_SINCE_SEASON).toBe(2027);
    expect(HALF_SHARE).toBe(0.5);
    expect(POSITIONAL_DRAW_POINTS).toBe(0.5);
  });

  it('keep the scale of the roles of the bonus for the whole game', () => {
    for (const role of [GK, DEF, MID, FWD]) {
      expect(ROLE_BONUS[role]).toBe(positionBonus(role, 'won'));
      expect(-ROLE_BONUS[role]).toBe(positionBonus(role, 'lost'));
    }
  });
});

describe('Halves: bonus of one half', () => {
  it('gives half the role for a win and minus half for a loss', () => {
    expect([GK, DEF, MID, FWD].map(r => halfBonus(r, 'won'))).toEqual([
      2, 1.5, 1, 0.5,
    ]);
    expect([GK, DEF, MID, FWD].map(r => halfBonus(r, 'lost'))).toEqual([
      -2, -1.5, -1, -0.5,
    ]);
  });

  it('gives +0.25 for a draw, whatever the role', () => {
    expect([GK, DEF, MID, FWD].map(r => halfBonus(r, 'draw'))).toEqual([
      0.25, 0.25, 0.25, 0.25,
    ]);
  });

  it('gives nothing for the half of the injury', () => {
    expect([GK, DEF, MID, FWD].map(r => halfBonus(r, 'injured'))).toEqual([
      0, 0, 0, 0,
    ]);
  });

  it('two halves in one role give the bonus of the whole game', () => {
    for (const role of [GK, DEF, MID, FWD]) {
      expect(halfBonus(role, 'won') * 2).toBe(positionBonus(role, 'won'));
    }
    expect(halfBonus(MID, 'draw') * 2).toBe(POSITIONAL_DRAW_POINTS);
  });
});

// Bonus lines of the examples of the spec; goals and passes added by hand
describe('Halves: examples of the spec, positional points', () => {
  it('H-01 defender, both halves, won: 1 + 1.5 + 1.5 = 4', () => {
    expect(1 + halfBonus(DEF, 'won') + halfBonus(DEF, 'won')).toBe(4);
  });

  it('H-03 midfielder, draw: 1 + 0.25 + 0.25 = 1.5', () => {
    expect(1 + halfBonus(MID, 'draw') + halfBonus(MID, 'draw')).toBe(1.5);
  });

  it('H-04 defender then forward, won: 2 + 1.5 + 0.5 = 4', () => {
    expect(2 + halfBonus(DEF, 'won') + halfBonus(FWD, 'won')).toBe(4);
  });

  it('H-06 goalkeeper injured in the 2nd half, won: 0 + 2 + 0 = 2', () => {
    expect(halfBonus(GK, 'won') + halfBonus(GK, 'injured')).toBe(2);
  });

  it('H-09 defender then midfielder injured in the 2nd half, lost: −1.5', () => {
    expect(halfBonus(DEF, 'lost') + halfBonus(MID, 'injured')).toBe(-1.5);
  });

  it('H-10 switched team, both halves won: 1 + 1.5 + 1 = 3.5', () => {
    expect(1 + halfBonus(DEF, 'won') + halfBonus(MID, 'won')).toBe(3.5);
  });

  it('H-11 switched team, half lost and half drawn: −1 + 0.25 = −0.75', () => {
    expect(halfBonus(MID, 'lost') + halfBonus(FWD, 'draw')).toBe(-0.75);
  });
});
