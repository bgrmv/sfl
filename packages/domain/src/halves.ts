// Halves of a game (GLOSSARY: Тайм, Половина бонуса; rules and examples:
// docs/specs/halves.md). The positional system counts every half on its own.
import { HALVES_FROM_SEASON } from '@sfl/schemas';
import { EnumPlayerPosition } from './metadata.js';

/** The first season counted by halves: S26/27 (`season: 2027`). */
export const HALVES_SINCE_SEASON = HALVES_FROM_SEASON;

/** The share of the game one half is worth. */
export const HALF_SHARE = 0.5;

/** A draw in the positional system: every player who played gets it, whatever the role. */
export const POSITIONAL_DRAW_POINTS = 0.5;

/** The bonus of the positional system for the whole game, by role (± by the result). */
export const ROLE_BONUS: Readonly<Record<EnumPlayerPosition, number>> = {
  [EnumPlayerPosition.Goalkeeper]: 4,
  [EnumPlayerPosition.Defender]: 3,
  [EnumPlayerPosition.Midfielder]: 2,
  [EnumPlayerPosition.Forward]: 1,
};

/** What one half was for the player: the result, or the half of his injury. */
export type HalfOutcome = 'won' | 'draw' | 'lost' | 'injured';

/**
 * The positional bonus of one half for the role the player had in it. A draw does not
 * depend on the role; without a role a win or a loss gives nothing (M-03).
 */
export function halfBonus(
  role: EnumPlayerPosition | null,
  outcome: HalfOutcome,
) {
  switch (outcome) {
    case 'won':
      return role ? ROLE_BONUS[role] * HALF_SHARE : 0;
    case 'lost':
      return role ? -ROLE_BONUS[role] * HALF_SHARE : 0;
    case 'draw':
      return POSITIONAL_DRAW_POINTS * HALF_SHARE;
    case 'injured':
      return 0;
  }
}
