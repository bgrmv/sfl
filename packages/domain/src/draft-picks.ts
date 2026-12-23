// The number of a pick (GLOSSARY: «Номер выбора», S10.139). The order of the rows of a team in
// `statistics` is the order its captain picked them. The captains pick in turns, the first draft
// first: its picks are 1, 3, 5…, those of the second draft 2, 4, 6… The captain is 0. A transfer
// player has a row in each team and is a pick of both.

export interface DraftRow {
  teamId?: unknown;
  isCaptain?: boolean | null;
}

export interface DraftPick<T> {
  row: T;
  /** 0 for the captain; then 1, 3, 5… in the first draft, 2, 4, 6… in the second. */
  pick: number;
}

const ofTeam = (row: DraftRow, teamId: string) =>
  row.teamId != null && String(row.teamId) === teamId;

/** The rows of a team in the order of the draft: the captain first, then the array order. */
export function draftOrder<T extends DraftRow>(
  rows: readonly T[],
  teamId: string,
): T[] {
  const team = rows.filter(r => ofTeam(r, teamId));
  return [...team.filter(r => r.isCaptain), ...team.filter(r => !r.isCaptain)];
}

/** `draft` is 1 for the team that picks first (the first team of the game), 2 for the other. */
export function draftPicks<T extends DraftRow>(
  rows: readonly T[],
  teamId: string,
  draft: 1 | 2,
): DraftPick<T>[] {
  const order = draftOrder(rows, teamId);
  const shift = order[0]?.isCaptain ? 0 : 1;
  return order.map((row, i) => {
    const turn = i + shift;
    return { row, pick: turn === 0 ? 0 : 2 * turn - 2 + draft };
  });
}

/**
 * Moves a row of a team from one place of its draft order to another (indexes of
 * `draftOrder`). The captain stays first; the rows of the team fill the places they had in the
 * array, so the other team keeps its places. Always a new array.
 */
export function reorderTeamRows<T extends DraftRow>(
  rows: readonly T[],
  teamId: string,
  from: number,
  to: number,
): T[] {
  const order = draftOrder(rows, teamId);
  const first = order[0]?.isCaptain ? 1 : 0;
  const inside = (i: number) => i >= first && i < order.length;
  if (from === to || !inside(from) || !inside(to)) return [...rows];
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  let next = 0;
  return rows.map(r => (ofTeam(r, teamId) ? order[next++] : r));
}
