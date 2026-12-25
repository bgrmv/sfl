import { sharedPlaces } from './places.js';

/** A player of a table with his points, whatever the table counts (sum, per game, a system). */
export interface ShiftRow {
  id: string;
  points: number;
}

/** Up is positive, down negative; `new`: no place before the last game. */
export type PlaceShift = number | 'new';

function placesOf(rows: readonly ShiftRow[]): Map<string, number> {
  const sorted = [...rows].sort((a, b) => b.points - a.points);
  const places = sharedPlaces(sorted.map(r => r.points));
  return new Map(sorted.map((r, i) => [r.id, places[i]]));
}

/**
 * The shift of the place since the previous game (GLOSSARY «Тренд места»): the place in the
 * same games without the last one minus the place now. `before` is `null` when there is no
 * game before the last one: nothing to compare with, no shifts.
 */
export function placeShifts(
  now: readonly ShiftRow[],
  before: readonly ShiftRow[] | null,
): Map<string, PlaceShift> {
  if (!before) return new Map();
  const was = placesOf(before);
  return new Map(
    [...placesOf(now)].map(([id, place]) => {
      const old = was.get(id);
      return [id, old === undefined ? 'new' : old - place];
    }),
  );
}
