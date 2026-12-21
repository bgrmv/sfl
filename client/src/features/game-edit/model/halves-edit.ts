import {
  wholeGameHalves,
  type HalfPosition,
  type InjuredInHalf,
  type RowHalves,
} from '@sfl/schemas';

// Editing the halves of a row in the match wizard (S10.104, S10.107; docs/specs/halves.md).
// Pure: the store and the table call these and keep nothing of their own.

/** The injury as the wizard offers it: the half-time is «injured in 2 with an empty 2nd half». */
export type InjuryChoice = 'none' | '1st' | 'half-time' | '2nd';

export const INJURY_CHOICES: readonly { value: InjuryChoice; label: string }[] =
  [
    { value: 'none', label: 'Not injured' },
    { value: '1st', label: 'Injured · 1st half' },
    { value: 'half-time', label: 'Injured · half-time' },
    { value: '2nd', label: 'Injured · 2nd half' },
  ];

const same = (a: HalfPosition | null, b: HalfPosition | null) =>
  (a?.position ?? null) === (b?.position ?? null) &&
  (a?.positionDetail ?? null) === (b?.positionDetail ?? null) &&
  (a === null) === (b === null);

/**
 * A new position for one half. The 2nd half follows the 1st while they are the same
 * (owner 2026-12-20): a pick in the 1st sets the 2nd too, until the 2nd is changed by
 * hand. An empty 2nd half (not played) never follows.
 */
export function pickHalf(
  halves: RowHalves,
  half: 1 | 2,
  value: HalfPosition,
): RowHalves {
  const [h1, h2] = halves;
  if (half === 2) return [h1, h2 === null ? null : { ...value }];
  const follows = h2 !== null && same(h1, h2);
  return [{ ...value }, follows ? { ...value } : h2];
}

/** The choice of the injury of a row, from what is stored. */
export function injuryOf(
  halves: RowHalves,
  injuredInHalf: InjuredInHalf | null | undefined,
): InjuryChoice {
  if (injuredInHalf === 1) return '1st';
  if (injuredInHalf === 2) return halves[1] === null ? 'half-time' : '2nd';
  return 'none';
}

/**
 * The halves and the injury after a choice of the injury: injured in the 1st half or at
 * half-time leaves the 2nd half empty; no injury or one in the 2nd half plays it again,
 * in the position of the 1st when it had none.
 */
export function setInjury(
  halves: RowHalves,
  choice: InjuryChoice,
): { halves: RowHalves; injuredInHalf: InjuredInHalf | null } {
  const [h1, h2] = halves;
  const played = h2 ?? (h1 ? { ...h1 } : null);
  switch (choice) {
    case '1st':
      return { halves: [h1, null], injuredInHalf: 1 };
    case 'half-time':
      return { halves: [h1, null], injuredInHalf: 2 };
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

/** Both halves of a row in one position: a row of a season before S26/27. */
export const bothHalves = (
  position: HalfPosition['position'],
  positionDetail: HalfPosition['positionDetail'],
): RowHalves => wholeGameHalves(position, positionDetail);
