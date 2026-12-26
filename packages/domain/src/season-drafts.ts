// Which draft wins more often (GLOSSARY «Драфт»): the results of the games by season (S10.193).
// Pure: the published games come in.
import type { SeasonDrafts } from '@sfl/schemas';
import type { IGameMetadata } from './metadata.js';

export interface DraftGame {
  season: number;
  metadata: Pick<IGameMetadata, 'scoreFirstDraft' | 'scoreSecondDraft'>;
}

/** By the score of the game, whatever a system says of one player; the newest season first. */
export function seasonDrafts(games: readonly DraftGame[]): SeasonDrafts[] {
  const bySeason = new Map<number, SeasonDrafts>();
  for (const { season, metadata } of games) {
    const row = bySeason.get(season) ?? {
      season,
      first: 0,
      draws: 0,
      second: 0,
    };
    const lead = metadata.scoreFirstDraft - metadata.scoreSecondDraft;
    row[lead > 0 ? 'first' : lead < 0 ? 'second' : 'draws'] += 1;
    bySeason.set(season, row);
  }
  return [...bySeason.values()].sort((a, b) => b.season - a.season);
}
