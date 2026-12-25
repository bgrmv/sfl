import { sharedPlaces } from './places.js';

export interface ShiftGame {
  points: number;
  goals: number;
}

/** A player with his points and goals per game number of one season. */
export interface ShiftPlayer {
  id: string;
  name: string;
  games: Readonly<Record<number, ShiftGame>>;
}

interface Standing {
  id: string;
  name: string;
  points: number;
  goals: number;
}

/** Table of the season up to `lastGame`; players without a game up to it are not in the table. */
function standings(
  players: readonly ShiftPlayer[],
  lastGame: number,
): Map<string, number> {
  const rows: Standing[] = players.flatMap(p => {
    const played = Object.entries(p.games).filter(
      ([n]) => Number(n) <= lastGame,
    );
    if (!played.length) {
      return [];
    }
    return [
      {
        id: p.id,
        name: p.name,
        points: played.reduce((s, [, g]) => s + g.points, 0),
        goals: played.reduce((s, [, g]) => s + g.goals, 0),
      },
    ];
  });
  rows.sort(
    (a, b) =>
      b.points - a.points ||
      b.goals - a.goals ||
      a.name.localeCompare(b.name),
  );
  const places = sharedPlaces(rows.map(r => r.points));
  return new Map(rows.map((r, i) => [r.id, places[i]]));
}

/**
 * Shift of the place since the previous game: the place before the last game of the
 * season minus the place after it (positive: the player rose). A player who has no place
 * before the last game gets no entry. Equal points share a place, as in the ranking.
 */
export function placeShifts(
  players: readonly ShiftPlayer[],
): Map<string, number> {
  const numbers = players.flatMap(p => Object.keys(p.games).map(Number));
  if (!numbers.length) {
    return new Map();
  }
  const last = Math.max(...numbers);
  const before = standings(players, last - 1);
  const after = standings(players, last);
  const shifts = new Map<string, number>();
  for (const [id, placeBefore] of before) {
    shifts.set(id, placeBefore - (after.get(id) as number));
  }
  return shifts;
}
