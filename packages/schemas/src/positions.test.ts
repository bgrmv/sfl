import { describe, expect, it } from 'vitest';

import { EnumPlayerPosition, EnumPlayerPositionDetail } from './enums.js';
import {
  POSITION_DETAILS,
  POSITION_ROLES,
  detailsOf,
  isValidPosition,
  positionName,
  roleOf,
} from './positions.js';

describe('positions catalogue', () => {
  it('has the four roles with standard codes', () => {
    expect(POSITION_ROLES.map(r => r.code)).toEqual(['GK', 'DEF', 'MID', 'FWD']);
  });

  it('describes every direction once, with role, name, side and icon', () => {
    const codes = Object.values(EnumPlayerPositionDetail);
    expect(POSITION_DETAILS.map(d => d.code).sort()).toEqual([...codes].sort());
    for (const d of POSITION_DETAILS) {
      expect(d.name.length).toBeGreaterThan(2);
      expect(['L', 'C', 'R']).toContain(d.side);
      expect(d.icon).toBe(`pos-${d.code.toLowerCase()}`);
    }
  });

  it('has the right, centre and left of each role, and the defensive and attacking midfielders', () => {
    const of = (r: EnumPlayerPosition) => detailsOf(r).map(d => d.code);
    expect(of(EnumPlayerPosition.Defender)).toEqual(['RB', 'CB', 'LB']);
    expect(of(EnumPlayerPosition.Midfielder)).toEqual(['RM', 'DM', 'CM', 'AM', 'LM']);
    expect(of(EnumPlayerPosition.Forward)).toEqual(['RF', 'CF', 'LF']);
  });

  it('gives a goalkeeper no directions', () => {
    expect(detailsOf(EnumPlayerPosition.Goalkeeper)).toEqual([]);
    expect(detailsOf(EnumPlayerPosition.Defender).map(d => d.code)).toContain('LB');
  });

  it('knows the role of a direction', () => {
    expect(roleOf(EnumPlayerPositionDetail.LeftBack)).toBe('DEF');
    expect(roleOf(EnumPlayerPositionDetail.RightForward)).toBe('FWD');
  });

  it('accepts no direction or a direction of the role, rejects the rest', () => {
    expect(isValidPosition(EnumPlayerPosition.Defender, null)).toBe(true);
    expect(isValidPosition(EnumPlayerPosition.Defender, EnumPlayerPositionDetail.LeftBack)).toBe(true);
    expect(isValidPosition(EnumPlayerPosition.Midfielder, EnumPlayerPositionDetail.LeftBack)).toBe(false);
    expect(isValidPosition(EnumPlayerPosition.Goalkeeper, EnumPlayerPositionDetail.CentreBack)).toBe(false);
    expect(isValidPosition(null, EnumPlayerPositionDetail.CentreBack)).toBe(false);
  });

  it('does not crash on a code it does not know (data before the migration)', () => {
    expect(positionName('FRWD' as never)).toBe('FRWD');
    expect(positionName('DEF', 'XX' as never)).toBe('Defender');
    expect(isValidPosition('DEF', 'XX' as never)).toBe(false);
  });

  it('names a position for a tooltip', () => {
    expect(positionName(null)).toBe('No position');
    expect(positionName(EnumPlayerPosition.Forward)).toBe('Forward');
    expect(positionName(EnumPlayerPosition.Defender, EnumPlayerPositionDetail.LeftBack)).toBe('Left-back (Defender)');
  });
});
