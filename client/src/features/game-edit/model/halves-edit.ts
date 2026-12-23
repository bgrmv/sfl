import {
  halvesOf,
  wholeGameHalves,
  type HalfPosition,
  type InjuredInHalf,
  type RowHalves,
  type RowWithHalves,
} from '@sfl/schemas';

// Editing the halves of a row in the match wizard (S10.104, S10.107; docs/specs/halves.md).
// Pure: the store and the table call these and keep nothing of their own.

/**
 * The injury as the wizard offers it: none, the 1st or the 2nd half. Nobody is injured in the
 * break (owner 2026-12-21): not coming out for the 2nd half because of an injury is the 2nd.
 */
export type InjuryChoice = 'none' | '1st' | '2nd';

export const INJURY_CHOICES: readonly {
  value: InjuryChoice;
  label: string;
  short: string;
}[] = [
  { value: 'none', label: 'Not injured', short: '—' },
  { value: '1st', label: 'Injured · 1st half', short: '1' },
  { value: '2nd', label: 'Injured · 2nd half', short: '2' },
];

const same = (a: HalfPosition | null, b: HalfPosition | null) =>
  (a?.position ?? null) === (b?.position ?? null) &&
  (a?.positionDetail ?? null) === (b?.positionDetail ?? null) &&
  (a === null) === (b === null);

/**
 * A new position for one half. The 2nd half follows the 1st while they are the same or the
 * 2nd has no position yet (owner 2026-12-20, 2026-12-21): a pick in the 1st sets the 2nd too,
 * until the 2nd is changed by hand. An empty 2nd half (not played) never follows.
 */
export function pickHalf(
  halves: RowHalves,
  half: 1 | 2,
  value: HalfPosition,
): RowHalves {
  const [h1, h2] = halves;
  if (half === 2) return [h1, h2 === null ? null : { ...value }];
  const follows = h2 !== null && (same(h1, h2) || !h2.position);
  return [{ ...value }, follows ? { ...value } : h2];
}

/** The choice of the injury of a row, from what is stored. */
export function injuryOf(
  injuredInHalf: InjuredInHalf | null | undefined,
): InjuryChoice {
  if (injuredInHalf === 1) return '1st';
  return injuredInHalf === 2 ? '2nd' : 'none';
}

/**
 * The halves and the injury after a choice of the injury: injured in the 1st half leaves the
 * 2nd half empty; no injury or one in the 2nd half plays it again, in the position of the 1st
 * when it had none.
 */
export function setInjury(
  halves: RowHalves,
  choice: InjuryChoice,
  transfer = false,
): { halves: RowHalves; injuredInHalf: InjuredInHalf | null } {
  const injuredInHalf = choice === '1st' ? 1 : choice === '2nd' ? 2 : null;
  // A row of a transfer plays one half: the injury never gives it the other one
  if (transfer) return { halves, injuredInHalf };
  const [h1, h2] = halves;
  const played = h2 ?? (h1 ? { ...h1 } : null);
  switch (choice) {
    case '1st':
      return { halves: [h1, null], injuredInHalf: 1 };
    case '2nd':
      return { halves: [h1, played], injuredInHalf: 2 };
    case 'none':
      return { halves: [h1, played], injuredInHalf: null };
  }
}

/**
 * A switch of team at half-time (GLOSSARY: Смена команды в перерыве): the row of the team of
 * the 1st half keeps it, the new row of the other team plays the 2nd, in the same position.
 */
export function switchedHalves(halves: RowHalves): {
  first: RowHalves;
  second: RowHalves;
} {
  const start = halves[0] ?? halves[1];
  return {
    first: [start ? { ...start } : null, null],
    second: [null, start ? { ...start } : null],
  };
}

/** A row as far as straightening its halves goes. */
export interface RowToFix extends RowWithHalves {
  id: string;
  isDual?: boolean;
}

const sameHalves = (a: RowHalves, b: RowHalves) =>
  same(a[0], b[0]) && same(a[1], b[1]);

/**
 * The rows whose halves break the one-position-a-half rule, with the halves they need
 * (P-07, P-08). A transfer: the row of the 1st half plays only it, the row of the 2nd only
 * the 2nd; when that is not clear (both rows have both halves, as the migration
 * `split-positions-by-half` and a row saved before the halves leave them), the first row in
 * the order is the team of the 1st half, as `setDual` makes it. Injured in the 1st half: the
 * 2nd is not played.
 */
export function halvesFixes(rows: readonly RowToFix[]): {
  id: string;
  halves: RowHalves;
}[] {
  const wanted = new Map<string, RowHalves>();
  const byPlayer = new Map<string, RowToFix[]>();
  for (const row of rows) {
    byPlayer.set(row.playerId, [...(byPlayer.get(row.playerId) ?? []), row]);
  }
  for (const own of byPlayer.values()) {
    const pair = own.length === 2 && own[0].teamId !== own[1].teamId;
    if (pair && own.some(r => r.isDual)) {
      const [a, b] = own.map(r => halvesOf(r));
      const split =
        (!!a[0] && !a[1] && !b[0] && !!b[1]) ||
        (!!b[0] && !b[1] && !a[0] && !!a[1]);
      if (!split) {
        wanted.set(own[0].id, [a[0] ?? a[1], null]);
        wanted.set(own[1].id, [null, b[1] ?? b[0]]);
      }
      continue;
    }
    for (const row of own) {
      const [h1, h2] = halvesOf(row);
      if (row.injuredInHalf === 1 && h2) wanted.set(row.id, [h1, null]);
    }
  }
  return rows
    .filter(row => {
      const next = wanted.get(row.id);
      return next && !(row.halves && sameHalves(halvesOf(row), next));
    })
    .map(row => ({ id: row.id, halves: wanted.get(row.id)! }));
}

/** Both halves of a row in one position: a row of a season before S26/27. */
export const bothHalves = (
  position: HalfPosition['position'],
  positionDetail: HalfPosition['positionDetail'],
): RowHalves => wholeGameHalves(position, positionDetail);
