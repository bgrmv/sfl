import { addForms, type CareerForm } from '@sfl/domain';
import {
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

/**
 * What the forecast of a game of `season` knows (GLOSSARY: Прогноз, S10.236): the whole previous
 * season and the published games of this one, every game with the same weight.
 */
export const knownForm = (
  player: PlayerLike,
  season: number,
  system: RatingSystem,
): CareerForm =>
  addForms(
    periodForm(player, String(season - 1), system),
    periodForm(player, String(season), system),
  );

/** The same of everybody: the league mean comes from them. */
export function knownForms(
  players: readonly PlayerLike[],
  season: number,
  system: RatingSystem,
): CareerForm[] {
  return players.map(p => knownForm(p, season, system));
}
