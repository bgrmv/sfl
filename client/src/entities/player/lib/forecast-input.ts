import type { CareerForm } from '@sfl/domain';
import {
  ALL_TIME,
  seasonMetadata,
  strengthFormOf,
  type PlayerLike,
  type RatingSystem,
  type SeasonKey,
} from './player-stats';

const NONE: CareerForm = { games: 0, points: 0, injured: 0 };

/**
 * What the forecast of @sfl/domain needs of a player in a system over a period (GLOSSARY:
 * Сила игрока): its games, its points, its games with an injury. The positional system counts
 * only its own games, from S26/27.
 */
export function periodForm(
  player: PlayerLike,
  period: SeasonKey,
  system: RatingSystem,
): CareerForm {
  const m = seasonMetadata(player, period);
  return m ? strengthFormOf(m, system) : NONE;
}

/** The form of the whole career: the forecast of a game stands on it. */
export const careerForm = (
  player: PlayerLike,
  system: RatingSystem,
): CareerForm => periodForm(player, ALL_TIME, system);

/** The careers of everybody in a system: the league mean comes from them. */
export function careerForms(
  players: readonly PlayerLike[],
  system: RatingSystem,
): CareerForm[] {
  return players.map(p => careerForm(p, system));
}
