import { describe, expect, it } from 'vitest';
import {
  moveCursor,
  positionGrid,
  sectorLines,
  type PositionCell,
} from './position-grid';

const code = (c: PositionCell) => (c.role ? c.role + ':' + c.detail : '—');
const at = (role: string, detail = '') =>
  positionGrid().findIndex(c => c.role === role && c.detail === detail);
const go = (from: number, key: string) =>
  code(positionGrid()[moveCursor(positionGrid(), from, key)]);

describe('positionGrid (S10.129): the positions on the beach pitch', () => {
  it('puts the dunes on top, the centre in the middle, the sea below', () => {
    const grid = positionGrid();
    const row = (r: number) =>
      grid
        .filter(c => c.row === r)
        .sort((a, b) => a.col - b.col)
        .map(code);
    expect(row(0)).toEqual(['—', 'DEF:', 'MID:', 'FWD:']);
    expect(row(1)).toEqual(['GK:', 'DEF:DUNE', 'MID:DUNE', 'FWD:DUNE']);
    expect(row(2)).toEqual([
      'DEF:CENTER',
      'MID:HOLD',
      'MID:CENTER',
      'MID:ATTACK',
      'FWD:CENTER',
    ]);
    expect(row(3)).toEqual(['DEF:SEA', 'MID:SEA', 'FWD:SEA']);
  });

  it('goes from the own goal to the attack: GK, DEF, MID, FWD', () => {
    const grid = positionGrid();
    const gk = grid[at('GK')];
    expect(gk).toMatchObject({ col: 0, row: 1, rowSpan: 3, colSpan: 1 });
    expect(grid[at('MID', 'SEA')]).toMatchObject({ col: 2, colSpan: 3 });
    expect(grid[at('MID', 'HOLD')]).toMatchObject({ col: 2, colSpan: 1 });
    expect(grid[at('MID', 'ATTACK')]).toMatchObject({ col: 4 });
    expect(grid[at('FWD', 'SEA')]).toMatchObject({ col: 5, row: 3 });
    expect(grid[at('MID')]).toMatchObject({ row: 0, col: 2, colSpan: 3 });
  });

  it('holds every position of the catalogue once, and "no position"', () => {
    const codes = positionGrid().map(code);
    expect(codes).toHaveLength(16);
    expect(new Set(codes).size).toBe(16);
  });
});

describe('moveCursor (S10.129): arrows over the pitch', () => {
  it('moves along a row and stops at its ends', () => {
    expect(go(at('MID', 'HOLD'), 'ArrowRight')).toBe('MID:CENTER');
    expect(go(at('DEF', 'CENTER'), 'ArrowLeft')).toBe('GK:');
    expect(go(at('FWD', 'SEA'), 'ArrowRight')).toBe('FWD:SEA');
    expect(go(at('GK'), 'ArrowLeft')).toBe('GK:');
  });

  it('moves up and down to the nearest cell over the same place', () => {
    expect(go(at('MID', 'CENTER'), 'ArrowUp')).toBe('MID:DUNE');
    expect(go(at('MID', 'DUNE'), 'ArrowDown')).toBe('MID:CENTER');
    expect(go(at('MID', 'DUNE'), 'ArrowUp')).toBe('MID:');
    expect(go(at('GK'), 'ArrowUp')).toBe('—');
    expect(go(at('FWD', 'SEA'), 'ArrowDown')).toBe('FWD:SEA');
    expect(go(at(''), 'ArrowDown')).toBe('GK:');
  });

  it('jumps to the ends of the row with Home and End', () => {
    expect(go(at('MID', 'CENTER'), 'Home')).toBe('GK:');
    expect(go(at('MID', 'CENTER'), 'End')).toBe('FWD:CENTER');
    expect(go(at('DEF'), 'Home')).toBe('—');
  });

  it('keeps the cursor on other keys', () => {
    expect(go(at('MID', 'CENTER'), 'x')).toBe('MID:CENTER');
  });
});

describe('sectorLines (S10.129): the dashed lines between the sectors', () => {
  it('parts every column, inside a role too, and the sides by rows', () => {
    expect(sectorLines(positionGrid())).toEqual({
      cols: [1, 2, 3, 4, 5],
      rows: [2, 3],
    });
  });
});
