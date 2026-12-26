import type { RankingRow } from '@entities/player';

/** From the attack to the goal, as the league reads a squad. */
export const PEOPLE_POSITIONS = [
  { key: 'FWD', name: 'Forwards' },
  { key: 'MID', name: 'Midfielders' },
  { key: 'DEF', name: 'Defenders' },
  { key: 'GK', name: 'Goalkeepers' },
  { key: 'None', name: 'Position not set' },
] as const;

export interface PeopleSection {
  key: string;
  name: string;
  people: RankingRow[];
}

/**
 * People by position (S10.198): the usual position from the card of the player, without it the one
 * he started in most often. Who played more goes first; an empty section is left out.
 */
export function peopleSections(
  rows: readonly RankingRow[],
  usual: ReadonlyMap<string, string>,
  only: string | null,
): PeopleSection[] {
  const placeOf = (r: RankingRow) => usual.get(r.id) ?? r.role ?? 'None';
  const sorted = [...rows].sort(
    (a, b) => b.days - a.days || a.name.localeCompare(b.name),
  );
  return PEOPLE_POSITIONS.filter(p => !only || p.key === only)
    .map(p => ({ ...p, people: sorted.filter(r => placeOf(r) === p.key) }))
    .filter(s => s.people.length);
}
