import { describe, expect, it } from 'vitest';
import {
  captainsPlayoff,
  currentPlayoffRound,
  playoffSize,
} from './captains-playoff.js';

const seeds = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9'];
const game = (
  number: number,
  first: string,
  second: string,
  scoreFirst: number,
  scoreSecond: number,
) => ({
  number,
  first,
  second,
  scoreFirst,
  scoreSecond,
});

describe('captainsPlayoff (8 → 1/4 → 1/2 → final, owner 2026-12-23)', () => {
  it('the 8 best by seed: 1–8, 4–5, 2–7, 3–6; the 9th stays out', () => {
    const p = captainsPlayoff(seeds, []);
    expect(p.rounds.map(r => r.name)).toEqual([
      'Quarterfinals',
      'Semifinals',
      'Final',
    ]);
    expect(p.rounds[0].matches.map(m => [m.seedA, m.seedB])).toEqual([
      [1, 8],
      [4, 5],
      [2, 7],
      [3, 6],
    ]);
    expect(p.rounds[1].matches.every(m => !m.a && !m.b)).toBe(true);
    expect(p.champion).toBeNull();
    expect(currentPlayoffRound(p)?.name).toBe('Quarterfinals');
  });

  it('7 games to the champion; other games and later rounds out of turn do not count', () => {
    const games = [
      game(46, 's8', 's1', 2, 1), // the 8th beats the 1st
      game(47, 's4', 's5', 0, 1),
      game(48, 's1', 's9', 9, 0), // not a play-off match
      game(49, 's2', 's7', 3, 3), // a draw: the 2nd goes on
      game(50, 's6', 's3', 0, 2),
      game(51, 's8', 's5', 1, 0),
      game(52, 's3', 's2', 2, 1),
      game(53, 's3', 's8', 4, 2),
    ];
    const p = captainsPlayoff(seeds, games);
    expect(p.rounds[0].matches.map(m => m.winner)).toEqual([
      's8',
      's5',
      's2',
      's3',
    ]);
    expect(p.rounds[0].matches[0]).toMatchObject({
      a: 's1',
      b: 's8',
      game: { number: 46, scoreA: 1, scoreB: 2 },
    });
    expect(p.rounds[1].matches.map(m => [m.a, m.b, m.winner])).toEqual([
      ['s5', 's8', 's8'],
      ['s2', 's3', 's3'],
    ]);
    expect(p.rounds[2].matches[0]).toMatchObject({
      a: 's3',
      b: 's8',
      winner: 's3',
    });
    expect(p.champion).toBe('s3');
    expect(currentPlayoffRound(p)).toBeNull();
  });

  it('fewer captains: 4–7 play semifinals, 3 the final, 2 and 1 nothing', () => {
    expect([8, 9, 7, 4, 3, 2, 1].map(playoffSize)).toEqual([
      8, 8, 4, 4, 2, 0, 0,
    ]);
    expect(
      captainsPlayoff(['a', 'b', 'c'], []).rounds.map(r => r.name),
    ).toEqual(['Final']);
    expect(captainsPlayoff(['a'], [])).toEqual({ rounds: [], champion: null });
  });
});
