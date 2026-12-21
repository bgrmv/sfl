import { detailsOf, POSITION_ROLES, type PositionSide } from '@sfl/schemas';

/**
 * A cell of the position picker laid out as the beach pitch (S10.129, GLOSSARY: Position): the
 * dunes on top (row 1), the centre (row 2), the sea below (row 3), as the owner asked for the
 * picker; the columns go from the own goal to the attack. Row 0 holds "no position" and each role without a direction.
 */
export interface PositionCell {
  /** `''` for "no position". */
  role: string;
  /** `''` for a role alone. */
  detail: string;
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
}

const SIDE_ROW: Record<PositionSide, number> = { dune: 1, center: 2, sea: 3 };

/** Built from the catalogue of `@sfl/schemas`: a new direction finds its place by its side. */
export function positionGrid(): readonly PositionCell[] {
  const cells: PositionCell[] = [];
  const first = POSITION_ROLES[0];
  // "No position" stands above the first column; a role with directions there needs its own
  let col = first && detailsOf(first.code).length ? 1 : 0;
  cells.push({ role: '', detail: '', row: 0, col: 0, rowSpan: 1, colSpan: 1 });
  for (const r of POSITION_ROLES) {
    const details = detailsOf(r.code);
    if (!details.length) {
      cells.push({
        role: r.code,
        detail: '',
        row: 1,
        col,
        rowSpan: 3,
        colSpan: 1,
      });
      col += 1;
      continue;
    }
    const width = Math.max(1, details.filter(d => d.side === 'center').length);
    cells.push({
      role: r.code,
      detail: '',
      row: 0,
      col,
      rowSpan: 1,
      colSpan: width,
    });
    let inCentre = 0;
    for (const d of details) {
      const centre = d.side === 'center';
      cells.push({
        role: r.code,
        detail: d.code,
        row: SIDE_ROW[d.side],
        col: centre ? col + inCentre++ : col,
        rowSpan: 1,
        colSpan: centre ? 1 : width,
      });
    }
    col += width;
  }
  return cells;
}

/**
 * Where the dashed lines start: every column but the first (the lines part the cells, inside a
 * role too) and every side row but the top one.
 */
export function sectorLines(grid: readonly PositionCell[]): {
  cols: number[];
  rows: number[];
} {
  const width = Math.max(...grid.map(c => c.col + c.colSpan));
  const cols = Array.from({ length: width - 1 }, (_, i) => i + 1);
  const rows = [...new Set(grid.filter(c => c.row > 0).map(c => c.row))]
    .sort((a, b) => a - b)
    .slice(1);
  return { cols, rows };
}

const cx = (c: PositionCell) => c.col + c.colSpan / 2;
const cy = (c: PositionCell) => c.row + c.rowSpan / 2;
const overlaps = (a0: number, a1: number, b0: number, b1: number) =>
  a0 < b1 && b0 < a1;

/** The nearest cell by the main axis, then the closest across it. */
function nearest(
  cells: readonly PositionCell[],
  main: (c: PositionCell) => number,
  cross: (c: PositionCell) => number,
) {
  return [...cells].sort((a, b) => main(a) - main(b) || cross(a) - cross(b))[0];
}

/** Grid navigation of the APG: arrows go to the neighbour on the pitch, Home and End to the ends of the row. */
export function moveCursor(
  grid: readonly PositionCell[],
  from: number,
  key: string,
): number {
  const cur = grid[from];
  if (!cur) return 0;
  const sameRows = (c: PositionCell) =>
    overlaps(c.row, c.row + c.rowSpan, cur.row, cur.row + cur.rowSpan);
  const sameCols = (c: PositionCell) =>
    overlaps(c.col, c.col + c.colSpan, cur.col, cur.col + cur.colSpan);
  const dx = (c: PositionCell) => Math.abs(cx(c) - cx(cur));
  const dy = (c: PositionCell) => Math.abs(cy(c) - cy(cur));
  const row = Math.floor(cy(cur));
  const inRow = grid.filter(c => c.row <= row && row < c.row + c.rowSpan);
  let to: PositionCell | undefined;
  switch (key) {
    case 'ArrowRight':
      to = nearest(
        grid.filter(c => c.col >= cur.col + cur.colSpan && sameRows(c)),
        c => c.col,
        dy,
      );
      break;
    case 'ArrowLeft':
      to = nearest(
        grid.filter(c => c.col + c.colSpan <= cur.col && sameRows(c)),
        c => -(c.col + c.colSpan),
        dy,
      );
      break;
    case 'ArrowDown':
      to = nearest(
        grid.filter(c => c.row >= cur.row + cur.rowSpan && sameCols(c)),
        c => c.row,
        dx,
      );
      break;
    case 'ArrowUp':
      to = nearest(
        grid.filter(c => c.row + c.rowSpan <= cur.row && sameCols(c)),
        c => -(c.row + c.rowSpan),
        dx,
      );
      break;
    case 'Home':
      to = nearest(inRow, c => c.col, dy);
      break;
    case 'End':
      to = nearest(inRow, c => -c.col, dy);
      break;
  }
  return to ? grid.indexOf(to) : from;
}
