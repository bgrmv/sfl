import { tableScore } from './game-metadata.js';

/** A team whose written final score is not the score of the table. */
export interface ScoreMismatch {
  teamId: string;
  /** What the table of the statistics gives (GLOSSARY: «Счёт»). */
  table: number;
  /** What the organiser wrote down. */
  written: number;
}

/**
 * The final score written down against the table (GLOSSARY: «Сверка счёта», S10.85). The score
 * of the game is always the table's; a team without a written number is not checked.
 */
export function scoreMismatches({
  finalScore,
  ...game
}: Parameters<typeof tableScore>[0] & {
  /** In the order of `teams`. */
  finalScore?: readonly (number | null)[] | null;
}): ScoreMismatch[] {
  if (!finalScore) return [];
  return tableScore(game).flatMap((table, i) => {
    const written = finalScore[i] ?? null;
    return written === null || written === table
      ? []
      : [{ teamId: game.teams[i].id.toString(), table, written }];
  });
}
