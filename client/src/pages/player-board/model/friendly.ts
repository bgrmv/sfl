import type { IGameDTO } from '@entities/game';

/**
 * The friendly games of a player in a season ("2027") or in all of them ("all"), S10.228. They are
 * outside his numbers (GLOSSARY: Дружеская игра), so they are counted here and nowhere else.
 */
export function friendlyOf(
  games: readonly Pick<IGameDTO, 'season' | 'statistics'>[],
  playerId: string,
  season: string,
): { games: number; goals: number; assists: number } | null {
  const own = games
    .filter(g => season === 'all' || String(g.season) === season)
    .flatMap(g => g.statistics.filter(s => s.playerId === playerId));
  if (!own.length) return null;
  const sum = (of: (s: (typeof own)[number]) => number | undefined) =>
    own.reduce((all, s) => all + (of(s) ?? 0), 0);
  return {
    games: own.length,
    goals:
      sum(s => s.goalsByFoot) +
      sum(s => s.goalsByHead) +
      sum(s => s.goalsByPenalty),
    assists: sum(s => s.assists),
  };
}
