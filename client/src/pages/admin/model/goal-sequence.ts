/** A line of the goal order: a goal (its index in the events) or the half-time divider. */
export type SequenceItem = { kind: 'goal'; goal: number } | { kind: 'half' };

/** The goals with the half-time after `halfTimeAfter` of them; no divider when it is null. */
export function sequenceOf(
  goals: number,
  halfTimeAfter: number | null,
): SequenceItem[] {
  const out: SequenceItem[] = [];
  for (let i = 0; i <= goals; i++) {
    if (i === halfTimeAfter) out.push({ kind: 'half' });
    if (i < goals) out.push({ kind: 'goal', goal: i });
  }
  return out;
}

/**
 * A line of the order moved from `from` to `to` (by a drag or a button): the new order of
 * the goals (old indices) and where the half-time stands now.
 */
export function moveInSequence(
  goals: number,
  halfTimeAfter: number | null,
  from: number,
  to: number,
): { order: number[]; halfTimeAfter: number | null } {
  const items = sequenceOf(goals, halfTimeAfter);
  if (from >= 0 && from < items.length && to >= 0 && to < items.length) {
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
  }
  const order = items.flatMap(x => (x.kind === 'goal' ? [x.goal] : []));
  const at = items.findIndex(x => x.kind === 'half');
  return { order, halfTimeAfter: at < 0 ? null : at };
}

/** The half-time a game gets at once (owner 2026-12-21): in the middle of the goals placed. */
export function defaultHalfTime(goals: number): number {
  return Math.ceil(goals / 2);
}

/** A goal taken out of the order: the half-time keeps the goals that stood before it. */
export function halfTimeAfterRemoval(
  halfTimeAfter: number | null,
  removed: number,
): number | null {
  if (halfTimeAfter === null) return null;
  return removed < halfTimeAfter ? halfTimeAfter - 1 : halfTimeAfter;
}
