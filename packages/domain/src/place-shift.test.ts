import { describe, expect, it } from 'vitest';

import { placeShifts, type ShiftRow } from './place-shift.js';

const table = (points: Record<string, number>): ShiftRow[] =>
  Object.entries(points).map(([id, value]) => ({ id, points: value }));

describe('placeShifts (GLOSSARY «Тренд места»: the table now against the table without the last game)', () => {
  it('positive for who rose, negative for who fell', () => {
    const shifts = placeShifts(
      table({ Anna: 5, Boris: 4, Clara: 7 }),
      table({ Anna: 5, Boris: 3, Clara: 1 }),
    );
    expect(Object.fromEntries(shifts)).toEqual({
      Clara: 2,
      Anna: -1,
      Boris: -1,
    });
  });

  it('zero when the place did not change', () => {
    const shifts = placeShifts(
      table({ Anna: 6, Boris: 2 }),
      table({ Anna: 5, Boris: 1 }),
    );
    expect(Object.fromEntries(shifts)).toEqual({ Anna: 0, Boris: 0 });
  });

  it('new for a player without a place before; he still pushes the others down', () => {
    const shifts = placeShifts(
      table({ Anna: 6, Newbie: 9 }),
      table({ Anna: 5 }),
    );
    expect(Object.fromEntries(shifts)).toEqual({ Newbie: 'new', Anna: -1 });
  });

  it('a player who skipped the last game still moves because of the others', () => {
    const shifts = placeShifts(
      table({ Anna: 5, Boris: 7 }),
      table({ Anna: 5, Boris: 3 }),
    );
    expect(Object.fromEntries(shifts)).toEqual({ Boris: 1, Anna: -1 });
  });

  it('equal points share a place, now and before (S10.177)', () => {
    expect(
      Object.fromEntries(
        placeShifts(
          table({ Anna: 3, Boris: 3, Clara: 1 }),
          table({ Anna: 3, Boris: 2, Clara: 1 }),
        ),
      ),
    ).toEqual({ Anna: 0, Boris: 1, Clara: 0 });
    // Both were first; the one who scored nothing is now second
    expect(
      Object.fromEntries(
        placeShifts(table({ Anna: 3, Boris: 5 }), table({ Anna: 3, Boris: 3 })),
      ),
    ).toEqual({ Boris: 0, Anna: -1 });
  });

  it('who is out of the table now has no shift', () => {
    expect(
      placeShifts(table({ Anna: 3 }), table({ Anna: 3, Boris: 5 })).has(
        'Boris',
      ),
    ).toBe(false);
  });

  it('nothing to compare with before the second game', () => {
    expect(placeShifts(table({ Anna: 5 }), null).size).toBe(0);
    expect(placeShifts([], null).size).toBe(0);
  });
});
