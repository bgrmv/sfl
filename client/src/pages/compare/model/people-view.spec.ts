import type { RankingRow } from '@entities/player';
import { describe, expect, it } from 'vitest';
import {
  barsOf,
  captainFormOf,
  captainRows,
  meetingRows,
  pickPair,
  playerRows,
  recordTiles,
  seasonParam,
} from './people-view';

const record = (games: number, won: number, draws: number, lost: number) => ({
  games,
  won,
  draws,
  lost,
});

describe('the comparison of two people (S10.59)', () => {
  it('a season in the address has both years, the career is all', () => {
    expect(['2027', '2010', 'all'].map(seasonParam)).toEqual([
      '26-27',
      '09-10',
      'all',
    ]);
  });

  it('the two of the address are never one person', () => {
    const [x, y, z] = ['x', 'y', 'z'].map(id => ({ id }));
    const rows = [x, y, z];
    expect(pickPair(rows, null, null)).toEqual([x, y]);
    expect(pickPair(rows, 'z', 'x')).toEqual([z, x]);
    // Only the second is named, and it is the first of the ranking
    expect(pickPair(rows, null, 'x')).toEqual([y, x]);
    expect(pickPair(rows, 'gone', 'x')).toEqual([y, x]);
    expect(pickPair(rows, 'y', 'y')).toEqual([y, x]);
    expect(pickPair([x], 'x', 'y')).toEqual([x, null]);
    expect(pickPair([], 'x', 'y')).toEqual([null, null]);
  });

  it('the leader of a row, and no leader of equal numbers', () => {
    const player = (over: object) =>
      ({
        pts: 1,
        days: 1,
        goals: 1,
        assists: 1,
        mvp: 1,
        pm: 1,
        lr: 1,
        ...over,
      }) as RankingRow;
    const rows = playerRows(player({ pts: 5, pm: -2 }), player({ pts: 3 }));
    expect(rows[0]).toMatchObject({ fa: '5', fb: '3', better: 'a' });
    expect(rows[1].better).toBeNull();
    expect(rows[5]).toMatchObject({ fa: '-2', fb: '+1', better: 'b' });
  });

  it('captains: rates by the draft, fewer goals against are better, no games are a dash', () => {
    const rows = captainRows(
      {
        a: {
          first: record(3, 2, 0, 1),
          second: record(1, 0, 0, 1),
          goalsFor: 10,
          goalsAgainst: 6,
        },
        b: {
          first: record(2, 1, 1, 0),
          second: record(0, 0, 0, 0),
          goalsFor: 4,
          goalsAgainst: 5,
        },
      },
      [2, 1],
    );
    expect(rows.map(r => [r.t, r.fa, r.fb, r.better])).toEqual([
      ['Games as captain', '4', '2', 'a'],
      ['Win rate', '50%', '50%', null],
      ['Win rate, 1st draft', '67%', '50%', 'a'],
      ['Win rate, 2nd draft', '0%', '–', null],
      ['Goals for, per game', '2.5', '2', 'a'],
      ['Goals against, per game', '1.5', '2.5', 'a'],
      ['Goal difference', '+4', '-1', 'a'],
      ['Best win streak', '2', '1', 'a'],
    ]);
  });

  it('a person the page does not know has no form as captain', () => {
    expect(captainFormOf([], 'x', '2027', 'Ancient')).toEqual({
      form: '',
      formInjured: [],
      streak: 0,
    });
  });

  it('the tiles of a record', () => {
    expect(
      recordTiles(record(9, 4, 2, 3), ['A wins', 'B wins']).map(
        t => `${t.label} ${t.value}`,
      ),
    ).toEqual(['Games 9', 'A wins 4', 'Draws 2', 'B wins 3']);
  });

  it('the last games: who won against the other, and what they did in one team', () => {
    const game = (scoreA: number, scoreB: number, together = false) => ({
      id: 'g',
      season: 2027,
      number: 4,
      playedAt: '2026-12-26T00:00:00.000Z',
      together,
      scoreA,
      scoreB,
    });
    const games = [
      game(3, 1),
      game(1, 3),
      game(2, 2),
      game(3, 1, true),
      game(1, 3, true),
      game(2, 2, true),
    ];
    const rows = meetingRows(games, ['Anna', 'Wolf']);
    expect(rows[0]).toMatchObject({
      title: 'S26/27 · Game 4',
      score: '3 : 1',
    });
    expect(rows.map(r => r.result)).toEqual([
      'Anna won',
      'Wolf won',
      'Draw',
      'In one team, won',
      'In one team, lost',
      'In one team, draw',
    ]);
  });
});

describe('the bars of a row (S10.194)', () => {
  it('one scale for both sides, a full scale for a share', () => {
    expect(barsOf({ a: 2, b: 1 }).map(b => b.width)).toEqual([100, 50]);
    expect(barsOf({ a: 50, b: 25, full: 100 }).map(b => b.width)).toEqual([
      50, 25,
    ]);
  });

  it('a number below zero keeps its size and is marked', () => {
    expect(barsOf({ a: -2, b: 5 })).toEqual([
      { width: 40, below: true },
      { width: 100, below: false },
    ]);
  });

  it('zero and nothing have no bar', () => {
    expect(barsOf({ a: 0, b: 0 }).map(b => b.width)).toEqual([0, 0]);
    expect(barsOf({ a: null, b: 3 }).map(b => b.width)).toEqual([0, 100]);
  });
});
