// The duel of two captains (GLOSSARY: Очки капитана, Разница капитанов, S10.149)
import { describe, expect, it } from 'vitest';
import { captainsDuel } from './captains-duel.js';
import {
  METADATA_BY_GAME_DEFAULT,
  METADATA_COMMON_TOTALS_GAME_DEFAULT,
} from './metadata.js';
import type { RangeGameInput } from './player-range-metadata.js';

type Outcome = 'W' | 'D' | 'L' | 'I';
const row = (
  points: number,
  outcome: Outcome,
  { captain = false, positional = null as number | null } = {},
) =>
  ({
    ...METADATA_BY_GAME_DEFAULT,
    ...METADATA_COMMON_TOTALS_GAME_DEFAULT,
    asCaptain: captain,
    asFirstDraft: true,
    ancient: { totalPoints: points, plusMinus: 0, lastResult: 0, outcome },
    positional:
      positional === null
        ? null
        : { totalPoints: positional, plusMinus: 0, lastResult: 0, outcome },
  }) as never;

const game = (
  season: number,
  number: number,
  players: Record<string, never>,
): RangeGameInput => ({
  id: `${season}-${number}`,
  season,
  number,
  metadata: {
    scoreFirstDraft: 1,
    scoreSecondDraft: 0,
    captainFirstDraft: 'a',
    captainSecondDraft: 'b',
    players,
  },
});
const captain = { captain: true };

describe('captainsDuel', () => {
  const games = [
    // Out of order: the form goes by the rounds
    game(2027, 1, {
      a: row(4, 'L', { captain: true, positional: 1.5 }),
      b: row(1, 'W', { captain: true, positional: 5 }),
    }),
    game(2026, 1, { a: row(3, 'W', captain), b: row(2, 'L', captain) }),
    game(2026, 2, { a: row(5, 'W'), b: row(1, 'L') }),
    game(2026, 3, { a: row(0, 'D', captain) }),
  ];

  it('points of the career, points and outcomes of the games as captain, the form', () => {
    const duel = captainsDuel(games, ['a', 'b'], 'ancient');
    expect(duel.a).toEqual({
      games: 4,
      points: 12,
      captainGames: 3,
      captainPoints: 7,
      won: 1,
      draws: 1,
      lost: 1,
      rate: 33,
      form: ['W', 'W', 'D', 'L'],
      winStreak: 2,
    });
    expect(duel.b).toMatchObject({ points: 4, captainPoints: 3 });
  });

  it('the difference is by the points of captain, over all time', () => {
    expect(captainsDuel(games, ['a', 'b'], 'ancient').difference).toBe(4);
    expect(captainsDuel(games, ['b', 'a'], 'ancient').difference).toBe(-4);
  });

  it('the meetings are the games both of them captained', () => {
    expect(captainsDuel(games, ['a', 'b'], 'ancient').meetings).toEqual({
      games: 2,
      aWins: 1,
      draws: 0,
      bWins: 1,
    });
  });

  it('the positional system counts only its own games, from S26/27', () => {
    const duel = captainsDuel(games, ['a', 'b'], 'positional');
    expect(duel.a).toMatchObject({
      games: 1,
      points: 1.5,
      captainGames: 1,
      lost: 1,
      form: ['L'],
    });
    expect(duel.difference).toBe(-3.5);
    expect(duel.meetings.games).toBe(1);
  });

  it('a captain without published games is unknown, not 0 points and 0 games', () => {
    const duel = captainsDuel(games, ['a', 'new'], 'ancient');
    expect(duel.b).toBeNull();
    expect(duel.difference).toBeNull();
    expect(duel.meetings.games).toBe(0);
  });

  it('who played and never led a team has points and no difference', () => {
    const duel = captainsDuel(
      [game(2026, 1, { a: row(3, 'W', captain), c: row(2, 'L') })],
      ['a', 'c'],
      'ancient',
    );
    expect(duel.b).toMatchObject({ points: 2, captainGames: 0, rate: 0 });
    expect(duel.difference).toBeNull();
  });
});
