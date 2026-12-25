import { POSITION_DETAILS, positionCode, positionName } from '@sfl/schemas';
import type {
  EnumPlayerPosition,
  EnumPlayerPositionDetail,
} from '@sfl/schemas';

/** The key of "no position" in a choice of several positions. */
export const NO_POSITION = 'None';

export interface ChosenPosition {
  key: string;
  /** `''` for "no position". */
  role: string;
  detail: string;
  name: string;
}

/** The key of a cell in a choice of several: a role (`DEF`), a code of a direction (`DS`) or `None`. */
export function positionKey(role: string, detail: string): string {
  if (!role) return NO_POSITION;
  return positionCode(role, detail || null) || role;
}

export function chosenPosition(key: string): ChosenPosition {
  const info = POSITION_DETAILS.find(d => d.short === key);
  const role = info?.role ?? (key === NO_POSITION ? '' : key);
  const detail = info?.code ?? '';
  return {
    key,
    role,
    detail,
    name: positionName(
      (role || null) as EnumPlayerPosition | null,
      (detail || null) as EnumPlayerPositionDetail | null,
    ),
  };
}

/**
 * Adds a position or takes it away. A role already holds all of its directions, so a role and a
 * direction of it are never chosen together: the last one pressed stays (S10.84).
 */
export function togglePosition(
  keys: readonly string[],
  key: string,
): readonly string[] {
  if (keys.includes(key)) return keys.filter(k => k !== key);
  const { role, detail } = chosenPosition(key);
  return [
    ...keys.filter(k => {
      const other = chosenPosition(k);
      return other.role !== role || (!!detail && !!other.detail);
    }),
    key,
  ];
}
