import { describe, expect, it } from 'vitest';

import { EnumPlayerPosition, EnumPlayerPositionDetail } from './enums.js';
import {
  POSITION_DETAILS,
  POSITION_ROLES,
  detailsOf,
  isValidPosition,
  positionCode,
  positionInfo,
  positionName,
  positionNameRu,
} from './positions.js';

const { Goalkeeper, Defender, Midfielder, Forward } = EnumPlayerPosition;
const D = EnumPlayerPositionDetail;

describe('positions catalogue (ADR 0032)', () => {
  it('has the four roles with standard codes and the letter of the code', () => {
    expect(POSITION_ROLES.map(r => r.code)).toEqual([
      'GK',
      'DEF',
      'MID',
      'FWD',
    ]);
    expect(POSITION_ROLES.map(r => r.letter)).toEqual(['G', 'D', 'M', 'F']);
  });

  it('has the directions sea, hold, center, attack and dune', () => {
    expect(Object.values(D)).toEqual([
      'SEA',
      'HOLD',
      'CENTER',
      'ATTACK',
      'DUNE',
    ]);
  });

  it('gives defenders and forwards sea, center and dune, midfielders also hold and attack', () => {
    const of = (r: EnumPlayerPosition) => detailsOf(r).map(d => d.code);
    expect(of(Defender)).toEqual(['SEA', 'CENTER', 'DUNE']);
    expect(of(Midfielder)).toEqual(['SEA', 'HOLD', 'CENTER', 'ATTACK', 'DUNE']);
    expect(of(Forward)).toEqual(['SEA', 'CENTER', 'DUNE']);
    expect(detailsOf(Goalkeeper)).toEqual([]);
  });

  it('codes a position with the letter of the role and the letter of the direction', () => {
    expect(POSITION_DETAILS.map(d => d.short)).toEqual([
      'DS',
      'DC',
      'DD',
      'MS',
      'MH',
      'MC',
      'MA',
      'MD',
      'FS',
      'FC',
      'FD',
    ]);
    expect(new Set(POSITION_DETAILS.map(d => d.short)).size).toBe(11);
    expect(positionCode(Goalkeeper)).toBe('GK');
    expect(positionCode(Defender)).toBe('DEF');
    expect(positionCode(Midfielder, D.Hold)).toBe('MH');
    expect(positionCode(null)).toBe('');
  });

  it('never reuses an old code with a new meaning', () => {
    const old = [
      'LB',
      'CB',
      'RB',
      'LM',
      'DM',
      'CM',
      'AM',
      'RM',
      'LF',
      'CF',
      'RF',
    ];
    for (const d of POSITION_DETAILS) expect(old).not.toContain(d.short);
  });

  it('puts sea and dune on their sides and the rest in the centre', () => {
    const side = (r: EnumPlayerPosition, d: EnumPlayerPositionDetail) =>
      positionInfo(r, d)?.side;
    expect(side(Defender, D.Sea)).toBe('sea');
    expect(side(Forward, D.Dune)).toBe('dune');
    expect(side(Midfielder, D.Hold)).toBe('center');
    expect(side(Midfielder, D.Attack)).toBe('center');
    expect(side(Forward, D.Center)).toBe('center');
  });

  it('accepts no direction or a direction of the role, rejects the rest', () => {
    expect(isValidPosition(Defender, null)).toBe(true);
    expect(isValidPosition(Defender, D.Sea)).toBe(true);
    expect(isValidPosition(Midfielder, D.Hold)).toBe(true);
    expect(isValidPosition(Defender, D.Hold)).toBe(false);
    expect(isValidPosition(Forward, D.Attack)).toBe(false);
    expect(isValidPosition(Goalkeeper, D.Center)).toBe(false);
    expect(isValidPosition(null, D.Center)).toBe(false);
  });

  it('does not crash on a code it does not know (data before the migration)', () => {
    expect(positionName('FRWD' as never)).toBe('FRWD');
    expect(positionName('DEF', 'LB' as never)).toBe('Defender');
    expect(positionCode('DEF', 'LB' as never)).toBe('DEF');
    expect(isValidPosition('DEF', 'LB' as never)).toBe(false);
  });

  it('names a position in English for a tooltip and in Russian for the symbols page', () => {
    expect(positionName(null)).toBe('No position');
    expect(positionName(Forward)).toBe('Forward');
    expect(positionName(Defender, D.Sea)).toBe('Sea defender');
    expect(positionName(Midfielder, D.Hold)).toBe('Holding midfielder');
    expect(positionName(Forward, D.Center)).toBe('Centre-forward');
    expect(positionNameRu(Defender, D.Dune)).toBe('Дюнный защитник');
    expect(positionNameRu(Goalkeeper)).toBe('Вратарь');
  });
});
