import { describe, expect, it } from 'vitest';
import { friendlyOf } from './friendly';

const game = (season: number, goalsByFoot: number) =>
  ({
    season,
    statistics: [
      { playerId: 'a', goalsByFoot, goalsByPenalty: 1, assists: 2 },
      { playerId: 'b', goalsByFoot: 9, assists: 9 },
    ],
  }) as never;

describe('friendlyOf', () => {
  it('adds up the games of the player, of a season or of all', () => {
    const games = [game(2026, 1), game(2027, 2)];
    expect(friendlyOf(games, 'a', '2027')).toEqual({
      games: 1,
      goals: 3,
      assists: 2,
    });
    expect(friendlyOf(games, 'a', 'all')).toEqual({
      games: 2,
      goals: 5,
      assists: 4,
    });
  });
  it('is nothing for who played none', () => {
    expect(friendlyOf([game(2026, 1)], 'z', 'all')).toBeNull();
    expect(friendlyOf([game(2026, 1)], 'a', '2027')).toBeNull();
  });
  it('his games as an invited player are his after he has joined the league', () => {
    const before = {
      ...(game(2026, 1) as object),
      invited: [{ id: 'b', name: 'Bee', playerId: 'z' }],
    } as never;
    expect(friendlyOf([before], 'z', 'all')).toMatchObject({
      games: 1,
      goals: 9,
    });
  });
});
