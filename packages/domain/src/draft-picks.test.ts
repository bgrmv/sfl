// The number of a pick (GLOSSARY: «Номер выбора», S10.139): the order of the rows of a team in
// `statistics` is the order its captain picked them; the captain is 0.
import { describe, expect, it } from 'vitest';

import { draftOrder, draftPicks, reorderTeamRows } from './draft-picks.js';

interface Row {
  id: string;
  teamId: string;
  isCaptain?: boolean;
}
const row = (id: string, teamId: string, isCaptain = false): Row => ({
  id,
  teamId,
  isCaptain,
});
const ids = (rows: readonly Row[]) => rows.map(r => r.id);

// Both teams picked in turns: the rows of the teams are mixed in the array
const GAME = [
  row('a1', 'A'),
  row('b-cap', 'B', true),
  row('a-cap', 'A', true),
  row('b1', 'B'),
  row('a2', 'A'),
  row('b2', 'B'),
  row('a3', 'A'),
];

describe('draftOrder', () => {
  it('puts the captain first, then the rows of the team in the order of the array', () => {
    expect(ids(draftOrder(GAME, 'A'))).toEqual(['a-cap', 'a1', 'a2', 'a3']);
    expect(ids(draftOrder(GAME, 'B'))).toEqual(['b-cap', 'b1', 'b2']);
  });

  it('a team without players is empty', () => {
    expect(draftOrder(GAME, 'C')).toEqual([]);
  });
});

describe('draftPicks', () => {
  it('the captain is 0; the first draft picks 1, 3, 5…', () => {
    expect(draftPicks(GAME, 'A', 1).map(p => [p.row.id, p.pick])).toEqual([
      ['a-cap', 0],
      ['a1', 1],
      ['a2', 3],
      ['a3', 5],
    ]);
  });

  it('the second draft picks 2, 4, 6…', () => {
    expect(draftPicks(GAME, 'B', 2).map(p => [p.row.id, p.pick])).toEqual([
      ['b-cap', 0],
      ['b1', 2],
      ['b2', 4],
    ]);
  });

  it('without a captain the first row is the first pick of its draft', () => {
    const rows = [row('x', 'A'), row('y', 'A')];
    expect(draftPicks(rows, 'A', 1).map(p => p.pick)).toEqual([1, 3]);
    expect(draftPicks(rows, 'A', 2).map(p => p.pick)).toEqual([2, 4]);
  });

  it('a transfer player is a pick of both teams', () => {
    const rows = [
      row('a-cap', 'A', true),
      row('A~p', 'A'),
      row('b-cap', 'B', true),
      row('b1', 'B'),
      row('B~p', 'B'),
    ];
    expect(draftPicks(rows, 'A', 1).at(-1)).toEqual({ row: rows[1], pick: 1 });
    expect(draftPicks(rows, 'B', 2).at(-1)).toEqual({ row: rows[4], pick: 4 });
  });
});

describe('reorderTeamRows', () => {
  it('moves a pick of the team; the other team keeps its places in the array', () => {
    const moved = reorderTeamRows(GAME, 'A', 3, 1);
    expect(ids(draftOrder(moved, 'A'))).toEqual(['a-cap', 'a3', 'a1', 'a2']);
    GAME.forEach((r, i) => {
      if (r.teamId === 'B') expect(moved[i]).toBe(r);
    });
  });

  it('keeps the rows of the team in the places they had in the array', () => {
    const moved = reorderTeamRows(GAME, 'A', 1, 2);
    expect(moved.map(r => r.teamId)).toEqual(GAME.map(r => r.teamId));
  });

  it('the captain does not move and nobody goes above him', () => {
    expect(ids(reorderTeamRows(GAME, 'A', 0, 2))).toEqual(ids(GAME));
    expect(ids(reorderTeamRows(GAME, 'A', 2, 0))).toEqual(ids(GAME));
  });

  it('without a captain the first row moves too', () => {
    const rows = [row('x', 'A'), row('y', 'A')];
    expect(ids(reorderTeamRows(rows, 'A', 1, 0))).toEqual(['y', 'x']);
  });

  it('a move out of the column or in place changes nothing and gives a new array', () => {
    for (const [from, to] of [
      [1, 1],
      [1, 9],
      [-1, 2],
    ]) {
      const moved = reorderTeamRows(GAME, 'A', from, to);
      expect(moved).not.toBe(GAME);
      expect(ids(moved)).toEqual(ids(GAME));
    }
  });
});
