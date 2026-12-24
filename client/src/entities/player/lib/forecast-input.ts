import type { CareerForm } from '@sfl/domain';
import {
  ALL_TIME,
  ratingOf,
  seasonMetadata,
  type PlayerLike,
  type RatingSystem,
} from './player-stats';

const NONE: CareerForm = { games: 0, points: 0, injured: 0 };

/**
 * What the forecast of @sfl/domain needs of the career of a player in a system (GLOSSARY:
 * Сила игрока): its games, its points, its games with an injury. The positional system counts
 * only its own games, from S26/27.
 */
export function careerForm(
  player: PlayerLike,
  system: RatingSystem,
): CareerForm {
  const m = seasonMetadata(player, ALL_TIME);
  if (!m) return NONE;
  const rating = ratingOf(m, system);
  if (!rating) return NONE;
  const outcomes = (rating as { gamesOutcomes?: unknown[] }).gamesOutcomes;
  const injured = (rating as { gamesInjured?: unknown[] }).gamesInjured;
  return {
    games: Array.isArray(outcomes)
      ? outcomes.length
      : system === 'Ancient'
        ? (m.totalGames ?? 0)
        : 0,
    points: rating.totalPoints ?? 0,
    injured: injured?.length ?? 0,
  };
}

/** The careers of everybody in a system: the league mean comes from them. */
export function careerForms(
  players: readonly PlayerLike[],
  system: RatingSystem,
): CareerForm[] {
  return players.map(p => careerForm(p, system));
}
