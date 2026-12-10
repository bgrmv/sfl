import type { GameEvent, GameEventKind } from '@sfl/schemas';

// The order of the goals places the totals of the players (S10.27): the statistics say who
// scored and passed, the order says when. These helpers tell what is still to be placed.

interface PoolRow {
  playerId: string;
  teamId: string;
  goalsByFoot?: number | null;
  goalsByHead?: number | null;
  goalsByPenalty?: number | null;
  goalsByOwn?: number | null;
  assists?: number | null;
}

/** A goal of the totals not yet in the order; `teamId` is the team the goal counts for. */
export interface GoalToPlace {
  authorId: string;
  kind: GameEventKind;
  teamId: string;
  left: number;
}

const FIELD = {
  goal: 'goalsByFoot',
  head: 'goalsByHead',
  penalty: 'goalsByPenalty',
  own: 'goalsByOwn',
} as const;
const KINDS = ['goal', 'head', 'penalty', 'own'] as const;

/** The row of the player whose number the event uses: an own goal is on the rival row. */
const rowKey = (e: GameEvent, teamIds: readonly string[]) =>
  `${e.kind === 'own' ? (teamIds.find(t => t !== e.teamId) ?? '') : e.teamId}|${e.authorId}`;

/** The goals of the totals still to place, by author and kind, in the order of the rows. */
export function goalsToPlace(
  rows: readonly PoolRow[],
  events: readonly GameEvent[],
  teamIds: readonly [string, string],
): GoalToPlace[] {
  const placed = new Map<string, number>();
  for (const e of events) {
    const key = `${rowKey(e, teamIds)}|${e.kind}`;
    placed.set(key, (placed.get(key) ?? 0) + 1);
  }
  return rows.flatMap(r =>
    KINDS.flatMap(kind => {
      const left =
        (r[FIELD[kind]] ?? 0) -
        (placed.get(`${r.teamId}|${r.playerId}|${kind}`) ?? 0);
      if (left <= 0) return [];
      const teamId =
        kind === 'own'
          ? (teamIds.find(t => t !== r.teamId) ?? r.teamId)
          : r.teamId;
      return [{ authorId: r.playerId, kind, teamId, left }];
    }),
  );
}

/** Assists of the totals not yet given in the order, by `teamId|playerId`. */
export function freeAssists(
  rows: readonly PoolRow[],
  events: readonly GameEvent[],
): Map<string, number> {
  const given = new Map<string, number>();
  for (const e of events) {
    if (e.kind === 'own') continue;
    for (const id of e.assistIds) {
      const key = `${e.teamId}|${id}`;
      given.set(key, (given.get(key) ?? 0) + 1);
    }
  }
  return new Map(
    rows.map(r => {
      const key = `${r.teamId}|${r.playerId}`;
      return [key, (r.assists ?? 0) - (given.get(key) ?? 0)];
    }),
  );
}

/** Every goal and every assist is placed, or there is no order at all (S10.27: all or none). */
export function orderComplete(
  rows: readonly PoolRow[],
  events: readonly GameEvent[],
  teamIds: readonly [string, string],
): boolean {
  if (!events.length) return true;
  return (
    goalsToPlace(rows, events, teamIds).length === 0 &&
    [...freeAssists(rows, events).values()].every(n => n === 0)
  );
}
