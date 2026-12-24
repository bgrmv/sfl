/** What the tally needs of a game: its season and its fans. */
export interface FanGameInput {
  season: number;
  fanIds?: readonly string[] | null;
}

/** The games of a person as a fan: over the career and in each season. */
export interface FanTally {
  career: number;
  seasons: Record<number, number>;
}

/**
 * How many games each person came to as a fan (GLOSSARY: Болельщик, S10.141): a fan belongs to
 * a game, not to a profile, so the mark of a person is this count. The caller passes the games
 * that count (published, not deleted); a person named twice in a game counts once.
 */
export function fanTallies(
  games: readonly FanGameInput[],
  only?: readonly string[],
): Map<string, FanTally> {
  const asked = only ? new Set(only) : null;
  const tallies = new Map<string, FanTally>();
  for (const game of games) {
    for (const id of new Set(game.fanIds ?? [])) {
      if (asked && !asked.has(id)) continue;
      const tally = tallies.get(id) ?? { career: 0, seasons: {} };
      tally.career += 1;
      tally.seasons[game.season] = (tally.seasons[game.season] ?? 0) + 1;
      tallies.set(id, tally);
    }
  }
  return tallies;
}

/** The games of a season in a tally; 0 without one. */
export function fanGamesIn(
  tally: FanTally | undefined,
  season: number,
): number {
  return tally?.seasons[season] ?? 0;
}

/** A place in the best fans: the person and his games in the period. */
export interface RankedFan {
  userId: string;
  games: number;
}

/**
 * The best fans (S10.141): over the career, or in one season when it is given. The most games
 * first; a tie by the id, so the order does not change between calls.
 */
export function rankFans(
  tallies: ReadonlyMap<string, FanTally>,
  season?: number,
): RankedFan[] {
  return [...tallies]
    .map(([userId, tally]) => ({
      userId,
      games: season === undefined ? tally.career : fanGamesIn(tally, season),
    }))
    .filter(f => f.games > 0)
    .sort((a, b) => b.games - a.games || a.userId.localeCompare(b.userId));
}
