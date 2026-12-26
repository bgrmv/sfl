/** A player as the search of "This is me" needs it. */
export interface ClaimablePlayer {
  id: string;
  displayName: string;
  /** Of the person; empty: none. */
  nickname: string;
  number?: number | null;
}

/**
 * The players for a search by name, nickname or shirt number (S10.91): a number
 * matches exactly, a text matches the start of a word first.
 */
export function matchPlayers<T extends ClaimablePlayer>(
  players: readonly T[],
  query: string,
  limit = 8,
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  if (/^\d+$/.test(q)) {
    return players.filter(p => p.number === Number(q)).slice(0, limit);
  }
  const textOf = (p: T) => `${p.displayName} ${p.nickname}`;
  const starts = (p: T) =>
    textOf(p)
      .toLowerCase()
      .split(/[\s._-]+/)
      .some(w => w.startsWith(q));
  const found = players.filter(p => textOf(p).toLowerCase().includes(q));
  return [...found.filter(starts), ...found.filter(p => !starts(p))].slice(
    0,
    limit,
  );
}
