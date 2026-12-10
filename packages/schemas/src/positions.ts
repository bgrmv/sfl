// The catalogue of positions: a role (the class, it sets the score bonus) and
// a direction inside it (the specialisation). One declaration for the client
// and the server; the words are the ones of GLOSSARY.md (Position).
import { EnumPlayerPosition, EnumPlayerPositionDetail } from './enums.js';

/** Side of the pitch: the axis of the future map of the pitch (left / centre / right). */
export type PositionSide = 'L' | 'C' | 'R';

export interface PositionRoleInfo {
  code: EnumPlayerPosition;
  /** Full name for tooltips and hints. */
  name: string;
  icon: string;
}

export interface PositionDetailInfo {
  code: EnumPlayerPositionDetail;
  role: EnumPlayerPosition;
  name: string;
  side: PositionSide;
  icon: string;
}

const { Goalkeeper, Defender, Midfielder, Forward } = EnumPlayerPosition;
const D = EnumPlayerPositionDetail;

export const POSITION_ROLES: readonly PositionRoleInfo[] = [
  { code: Goalkeeper, name: 'Goalkeeper', icon: 'pos-gk' },
  { code: Defender, name: 'Defender', icon: 'pos-def' },
  { code: Midfielder, name: 'Midfielder', icon: 'pos-mid' },
  { code: Forward, name: 'Forward', icon: 'pos-fwd' },
];

const detail = (
  code: EnumPlayerPositionDetail,
  role: EnumPlayerPosition,
  name: string,
  side: PositionSide,
): PositionDetailInfo => ({ code, role, name, side, icon: `pos-${code.toLowerCase()}` });

export const POSITION_DETAILS: readonly PositionDetailInfo[] = [
  detail(D.RightBack, Defender, 'Right-back', 'R'),
  detail(D.CentreBack, Defender, 'Centre-back', 'C'),
  detail(D.LeftBack, Defender, 'Left-back', 'L'),
  detail(D.RightMidfielder, Midfielder, 'Right midfielder', 'R'),
  detail(D.DefensiveMidfielder, Midfielder, 'Defensive midfielder', 'C'),
  detail(D.CentralMidfielder, Midfielder, 'Central midfielder', 'C'),
  detail(D.AttackingMidfielder, Midfielder, 'Attacking midfielder', 'C'),
  detail(D.LeftMidfielder, Midfielder, 'Left midfielder', 'L'),
  detail(D.RightForward, Forward, 'Right forward', 'R'),
  detail(D.CentreForward, Forward, 'Centre-forward', 'C'),
  detail(D.LeftForward, Forward, 'Left forward', 'L'),
];

/** `undefined` for a code the catalogue does not know (data not migrated yet): callers must cope. */
export function roleInfo(role: string): PositionRoleInfo | undefined {
  return POSITION_ROLES.find(r => r.code === role);
}

export function detailInfo(code: string): PositionDetailInfo | undefined {
  return POSITION_DETAILS.find(d => d.code === code);
}

/** The directions of a role; a goalkeeper has none. */
export function detailsOf(role: EnumPlayerPosition): readonly PositionDetailInfo[] {
  return POSITION_DETAILS.filter(d => d.role === role);
}

export function roleOf(code: EnumPlayerPositionDetail): EnumPlayerPosition | undefined {
  return detailInfo(code)?.role;
}

/** `true` when the pair is allowed: no direction, or a direction of that role. */
export function isValidPosition(
  role: EnumPlayerPosition | null | undefined,
  positionDetail: EnumPlayerPositionDetail | null | undefined,
): boolean {
  if (!positionDetail) return true;
  return !!role && roleOf(positionDetail) === role;
}

/** Tooltip text: the direction name with its role, or the role name. */
export function positionName(
  role: EnumPlayerPosition | null | undefined,
  positionDetail?: EnumPlayerPositionDetail | null,
): string {
  if (!role) return 'No position';
  const roleName = roleInfo(role)?.name;
  // An unknown role (old data) is shown as it is, never a crash
  if (!roleName) return role;
  const detail = positionDetail ? detailInfo(positionDetail) : undefined;
  if (detail && isValidPosition(role, positionDetail)) {
    return `${detail.name} (${roleName})`;
  }
  return roleName;
}
