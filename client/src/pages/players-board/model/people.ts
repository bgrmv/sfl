import type { RankingRow } from '@entities/player';
import { byName } from '@shared/i18n';

/** From the attack to the goal, as the league reads a squad. */
export const PEOPLE_POSITIONS = ['FWD', 'MID', 'DEF', 'GK', 'None'] as const;

export interface PeopleSection {
  key: (typeof PEOPLE_POSITIONS)[number];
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
    (a, b) => b.days - a.days || byName(a.name, b.name),
  );
  return PEOPLE_POSITIONS.filter(key => !only || key === only)
    .map(key => ({ key, people: sorted.filter(r => placeOf(r) === key) }))
    .filter(s => s.people.length);
}
