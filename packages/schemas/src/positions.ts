// The catalogue of positions: a role (the class, it sets the score bonus) and
// a direction inside it (a side of the pitch or a depth). One declaration for the
// client and the server; the words are the ones of GLOSSARY.md (Position, ADR 0032).
import { EnumPlayerPosition, EnumPlayerPositionDetail } from './enums.js';

/** Side of the pitch: the axis of the future map of the pitch. Sea and dune do not change with the ends. */
export type PositionSide = 'sea' | 'center' | 'dune';

export interface PositionRoleInfo {
  code: EnumPlayerPosition;
  /** The first letter of the two-letter code of a position. */
  letter: string;
  /** Full name for tooltips and hints. */
  name: string;
  nameRu: string;
  icon: string;
}

/** A direction of one role: the pair role + direction, with its code and names. */
export interface PositionDetailInfo {
  code: EnumPlayerPositionDetail;
  role: EnumPlayerPosition;
  /** The second letter of the code, on the colour of the side in the tile. */
  letter: string;
  /** Two letters: of the role and of the direction (`DS`, `MH`). */
  short: string;
  /** Full name in English, for tooltips. */
  name: string;
  nameRu: string;
  side: PositionSide;
}

const { Goalkeeper, Defender, Midfielder, Forward } = EnumPlayerPosition;
const D = EnumPlayerPositionDetail;

export const POSITION_ROLES: readonly PositionRoleInfo[] = [
  {
    code: Goalkeeper,
    letter: 'G',
    name: 'Goalkeeper',
    nameRu: 'Вратарь',
    icon: 'pos-gk',
  },
  {
    code: Defender,
    letter: 'D',
    name: 'Defender',
    nameRu: 'Защитник',
    icon: 'pos-def',
  },
  {
    code: Midfielder,
    letter: 'M',
    name: 'Midfielder',
    nameRu: 'Полузащитник',
    icon: 'pos-mid',
  },
  {
    code: Forward,
    letter: 'F',
    name: 'Forward',
    nameRu: 'Нападающий',
    icon: 'pos-fwd',
  },
];

/** The words of a direction: its letter and side. */
export const DIRECTIONS: Readonly<
  Record<
    EnumPlayerPositionDetail,
    { letter: string; side: PositionSide; name: string; nameRu: string }
  >
> = {
  [D.Sea]: { letter: 'S', side: 'sea', name: 'Sea', nameRu: 'Море' },
  [D.Hold]: { letter: 'H', side: 'center', name: 'Hold', nameRu: 'Опорный' },
  [D.Center]: { letter: 'C', side: 'center', name: 'Center', nameRu: 'Центр' },
  [D.Attack]: {
    letter: 'A',
    side: 'center',
    name: 'Attack',
    nameRu: 'Атакующий',
  },
  [D.Dune]: { letter: 'D', side: 'dune', name: 'Dune', nameRu: 'Дюна' },
};

const detail = (
  role: EnumPlayerPosition,
  code: EnumPlayerPositionDetail,
  name: string,
  nameRu: string,
): PositionDetailInfo => {
  const { letter, side } = DIRECTIONS[code];
  const roleLetter = POSITION_ROLES.find(r => r.code === role)!.letter;
  return {
    code,
    role,
    letter,
    short: `${roleLetter}${letter}`,
    name,
    nameRu,
    side,
  };
};

/** Every allowed pair, in the order of the pitch: sea, centre, dune. */
export const POSITION_DETAILS: readonly PositionDetailInfo[] = [
  detail(Defender, D.Sea, 'Sea defender', 'Морской защитник'),
  detail(Defender, D.Center, 'Centre-back', 'Центральный защитник'),
  detail(Defender, D.Dune, 'Dune defender', 'Дюнный защитник'),
  detail(Midfielder, D.Sea, 'Sea midfielder', 'Морской полузащитник'),
  detail(Midfielder, D.Hold, 'Holding midfielder', 'Опорный полузащитник'),
  detail(
    Midfielder,
    D.Center,
    'Central midfielder',
    'Центральный полузащитник',
  ),
  detail(
    Midfielder,
    D.Attack,
    'Attacking midfielder',
    'Атакующий полузащитник',
  ),
  detail(Midfielder, D.Dune, 'Dune midfielder', 'Дюнный полузащитник'),
  detail(Forward, D.Sea, 'Sea forward', 'Морской нападающий'),
  detail(Forward, D.Center, 'Centre-forward', 'Центральный нападающий'),
  detail(Forward, D.Dune, 'Dune forward', 'Дюнный нападающий'),
];

/** `undefined` for a code the catalogue does not know (data not migrated yet): callers must cope. */
export function roleInfo(role: string): PositionRoleInfo | undefined {
  return POSITION_ROLES.find(r => r.code === role);
}

/** The pair role + direction; `undefined` when the direction is not one of that role. */
export function positionInfo(
  role: string | null | undefined,
  positionDetail: string | null | undefined,
): PositionDetailInfo | undefined {
  if (!role || !positionDetail) return undefined;
  return POSITION_DETAILS.find(
    d => d.role === role && d.code === positionDetail,
  );
}

/** The directions of a role; a goalkeeper has none. */
export function detailsOf(
  role: EnumPlayerPosition,
): readonly PositionDetailInfo[] {
  return POSITION_DETAILS.filter(d => d.role === role);
}

/** `true` when the pair is allowed: no direction, or a direction of that role. */
export function isValidPosition(
  role: EnumPlayerPosition | null | undefined,
  positionDetail: EnumPlayerPositionDetail | null | undefined,
): boolean {
  if (!positionDetail) return true;
  return !!positionInfo(role, positionDetail);
}

/** The code to show: two letters (`DS`), the role alone without a direction (`DEF`, `GK`), `''` without a role. */
export function positionCode(
  role: string | null | undefined,
  positionDetail?: string | null,
): string {
  if (!role) return '';
  return positionInfo(role, positionDetail)?.short ?? role;
}

/** Tooltip text: the full name of the pair, or the role name. */
export function positionName(
  role: EnumPlayerPosition | null | undefined,
  positionDetail?: EnumPlayerPositionDetail | null,
): string {
  if (!role) return 'No position';
  // An unknown role (old data) is shown as it is, never a crash
  const roleName = roleInfo(role)?.name;
  if (!roleName) return role;
  return positionInfo(role, positionDetail)?.name ?? roleName;
}

/** The Russian name, for the page of symbols. */
export function positionNameRu(
  role: EnumPlayerPosition | null | undefined,
  positionDetail?: EnumPlayerPositionDetail | null,
): string {
  if (!role) return 'Без позиции';
  const roleName = roleInfo(role)?.nameRu;
  if (!roleName) return role;
  return positionInfo(role, positionDetail)?.nameRu ?? roleName;
}
