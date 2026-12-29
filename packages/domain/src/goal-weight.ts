// How much a goal weighs (GLOSSARY: «Счёт», «Гол», «Автогол»): the one rule for the score, the
// points, the course of the game and the winning goal.
import type { GameEvent } from './game-metadata.js';

type Attack = Pick<GameEvent, 'kind' | 'attack'>;

/** The attack ended with a header: a goal by head, a penalty or an own goal after one (S10.222). */
export const isAfterHeader = ({ kind, attack }: Attack): boolean =>
  kind === 'head' ||
  ((kind === 'penalty' || kind === 'own') && attack === 'head');

/** A goal after a header weighs 2 in the score and in the points, the others 1. */
export const goalWeight = (event: Attack): 1 | 2 =>
  isAfterHeader(event) ? 2 : 1;
