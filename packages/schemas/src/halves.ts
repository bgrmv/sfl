// Halves of a game (GLOSSARY: Тайм, Травма, Смена команды в перерыве; rules and checks:
// docs/specs/halves.md). One declaration for the client, the server and the domain.
import { EnumPlayerPosition, EnumPlayerPositionDetail } from './enums.js';

/** The first season counted by halves: S26/27 (`season: 2027`). */
export const HALVES_FROM_SEASON = 2027;

/** Whether a game of the season is counted by halves. */
export function isHalvesSeason(season: number | null | undefined): boolean {
  return (
    season !== null && season !== undefined && season >= HALVES_FROM_SEASON
  );
}

/**
 * A game has positions (a role and a direction) from S26/27 only (owner 2026-12-21,
 * GLOSSARY: Позиция): before it they are neither entered, nor needed, nor shown.
 */
export function hasPositions(season: number | null | undefined): boolean {
  return isHalvesSeason(season);
}

/**
 * Two rating systems, ANCIENT and POSITIONAL, exist from S26/27 only (owner 2026-12-21,
 * GLOSSARY: Новая система счёта): without positions the positional one is not counted, and
 * an older season is shown in ANCIENT without a switch.
 */
export function hasPositionalSystem(
  season: number | null | undefined,
): boolean {
  return hasPositions(season);
}

/** The position of a player in one half; `null` in the list: the half was not played for this team. */
export interface HalfPosition {
  position: EnumPlayerPosition | null;
  positionDetail: EnumPlayerPositionDetail | null;
}

/** The halves of a row: the 1st and the 2nd, `null` when not played. */
export type RowHalves = readonly [HalfPosition | null, HalfPosition | null];

/** The half of the injury: 1 or 2 (2 with an empty 2nd half: at half-time). */
export type InjuredInHalf = 1 | 2;

/** A row as far as the halves go; a row saved before the halves has only `position`. */
export interface RowWithHalves {
  playerId: string;
  teamId: string;
  halves?: readonly (HalfPosition | null)[] | null;
  injuredInHalf?: InjuredInHalf | null;
  position?: EnumPlayerPosition | null;
  positionDetail?: EnumPlayerPositionDetail | null;
}

/** Both halves in one position: a row saved before the halves (migration `split-positions-by-half`). */
export function wholeGameHalves(
  position: EnumPlayerPosition | null | undefined,
  positionDetail: EnumPlayerPositionDetail | null | undefined,
): RowHalves {
  const half = {
    position: position ?? null,
    positionDetail: positionDetail ?? null,
  };
  return [half, { ...half }];
}

/** The halves of a row; an old row without them played both in its position. */
export function halvesOf(row: RowWithHalves): RowHalves {
  if (row.halves && row.halves.length) {
    return [row.halves[0] ?? null, row.halves[1] ?? null];
  }
  return wholeGameHalves(row.position, row.positionDetail);
}

/**
 * The starting position (ADR 0031): the position of the first half played. The server
 * writes it into `position` / `positionDetail`; nobody else does.
 */
export function startingPosition(
  halves: readonly (HalfPosition | null)[],
): HalfPosition {
  const first = halves.find(half => half !== null && half !== undefined);
  return {
    position: first?.position ?? null,
    positionDetail: first?.position ? (first.positionDetail ?? null) : null,
  };
}

/** The checks of the halves before a game S26/27 is published (P-01…P-09). */
export const HALVES_RULE_MESSAGES = {
  'P-01': 'Mark the half-time in the order of the goals',
  'P-02': 'The half-time is after more goals than the game has',
  'P-03': 'A half the player played needs a position',
  'P-04': 'The player played no half',
  'P-05': 'The player starts only in the 2nd half: there are no late arrivals',
  'P-06':
    'The player left after the 1st half without an injury or a switch of team',
  'P-07': 'The player was injured in the 1st half and played on',
  'P-08':
    'Two rows of one player are the 1st half for one team and the 2nd for the other',
  'P-09': 'Enter the order of the goals: from S26/27 it is required',
  'P-10': 'Each team needs exactly one goalkeeper in each half',
} as const;

export type HalvesRule = keyof typeof HALVES_RULE_MESSAGES;

/** The step of the match wizard where a check is fixed. */
export const HALVES_RULE_STEP: Record<HalvesRule, 'order' | 'statistics'> = {
  'P-01': 'order',
  'P-02': 'order',
  'P-03': 'statistics',
  'P-04': 'statistics',
  'P-05': 'statistics',
  'P-06': 'statistics',
  'P-07': 'statistics',
  'P-08': 'statistics',
  'P-09': 'order',
  'P-10': 'statistics',
};

export interface HalvesViolation {
  rule: HalvesRule;
  playerId?: string;
  /** P-10: the team and the half (1 or 2) without exactly one goalkeeper, and how many it has. */
  teamId?: string;
  half?: 1 | 2;
  count?: number;
}

export interface GameHalvesToCheck {
  halfTimeAfter?: number | null;
  /** The number of goals of the game, from the totals of the players. */
  goals: number;
  /** The number of goals in the order of the goals; 0 when the order is not entered. */
  orderedGoals: number;
  statistics: readonly RowWithHalves[];
}

const played = (half: HalfPosition | null) => half !== null;

/** Every broken check of the halves (P-01…P-09) of a game counted by halves. */
export function halvesViolations(game: GameHalvesToCheck): HalvesViolation[] {
  const out: HalvesViolation[] = [];
  if (game.halfTimeAfter === null || game.halfTimeAfter === undefined) {
    out.push({ rule: 'P-01' });
  } else if (game.halfTimeAfter > game.goals) {
    out.push({ rule: 'P-02' });
  }
  // The score of each half comes from the order of the goals: without all of it the
  // plus-minus, the result of a half and a transfer cannot be counted (S10.114)
  if (game.orderedGoals !== game.goals) {
    out.push({ rule: 'P-09' });
  }

  const rowsOf = new Map<string, RowWithHalves[]>();
  for (const row of game.statistics) {
    rowsOf.set(row.playerId, [...(rowsOf.get(row.playerId) ?? []), row]);
  }

  for (const [playerId, rows] of rowsOf) {
    const add = (rule: HalvesRule) => {
      if (!out.some(v => v.rule === rule && v.playerId === playerId)) {
        out.push({ rule, playerId });
      }
    };
    const halves = rows.map(halvesOf);

    for (const [h1, h2] of halves) {
      if ([h1, h2].some(half => half && !half.position)) add('P-03');
      if (!played(h1) && !played(h2)) add('P-04');
    }

    if (rows.length > 2) {
      add('P-08');
      continue;
    }
    if (rows.length === 2) {
      const [a, b] = halves;
      const isSwitch =
        rows[0].teamId !== rows[1].teamId &&
        ((played(a[0]) && !played(a[1]) && !played(b[0]) && played(b[1])) ||
          (played(b[0]) && !played(b[1]) && !played(a[0]) && played(a[1])));
      if (!isSwitch) {
        add('P-08');
        continue;
      }
      // A switch: the injury of the 1st half ends the game of the player
      const first = played(a[0]) ? rows[0] : rows[1];
      if (first.injuredInHalf === 1) add('P-07');
      continue;
    }

    const [row] = rows;
    const [h1, h2] = halves[0];
    if (!played(h1) && played(h2)) add('P-05');
    if (played(h1) && !played(h2) && !row.injuredInHalf) add('P-06');
    if (row.injuredInHalf === 1 && played(h2)) add('P-07');
  }
  return out;
}

/**
 * Two goalkeepers (P-10, GLOSSARY: Позиция, S10.130): from S26/27 each team has exactly one
 * goalkeeper in each half. A half is counted for the team of its row, so a transfer player
 * counts for the team he played that half for.
 */
export function goalkeeperViolations(
  teamIds: readonly string[],
  statistics: readonly RowWithHalves[],
): HalvesViolation[] {
  const out: HalvesViolation[] = [];
  for (const teamId of teamIds) {
    for (const h of [0, 1] as const) {
      const count = statistics.filter(
        row =>
          row.teamId === teamId &&
          halvesOf(row)[h]?.position === EnumPlayerPosition.Goalkeeper,
      ).length;
      if (count !== 1) {
        out.push({ rule: 'P-10', teamId, half: h === 0 ? 1 : 2, count });
      }
    }
  }
  return out;
}

/** The players with two rows: transfer players (GLOSSARY «Переходящий игрок»). */
export function transferPlayerIds(
  statistics: readonly { playerId: string }[],
): Set<string> {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const { playerId } of statistics) {
    if (seen.has(playerId)) twice.add(playerId);
    seen.add(playerId);
  }
  return twice;
}

/**
 * The checks of the halves of a game before S26/27 (S10.118): the halves were always there,
 * so a transfer player needs his halves, the divider and the order of the goals in every
 * season. Only the checks of the game and of the transfer players; none without a transfer.
 */
export function transferHalvesViolations(
  game: GameHalvesToCheck,
): HalvesViolation[] {
  const transfers = transferPlayerIds(game.statistics);
  if (!transfers.size) return [];
  return halvesViolations(game).filter(
    v => !v.playerId || transfers.has(v.playerId),
  );
}
