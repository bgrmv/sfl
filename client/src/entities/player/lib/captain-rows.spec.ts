import { describe, expect, it } from 'vitest';
import { captainRows } from './captain-rows';
import type { PlayerLike } from './player-stats';

const captain = (id: string, results: number[], led = results.length) => {
  const gamesIds = results.map((_, i) => `g${i}`);
  return {
    id,
    displayName: id,
    metadata: {
      bySeason: {
        2027: {
          gamesIds,
          gamesResults: results,
          captainedGamesIds: gamesIds.slice(0, led),
          ancientRatingSystem: {},
        },
      },
    },
  } as unknown as PlayerLike;
};

describe('captainRows: the captains of a season (S10.165)', () => {
  it('puts captains with fewer than 5 games after the rest, then by win rate', () => {
    const rows = captainRows(
      [
        captain('Otter', [1, 1]),
        captain('Wolf', [1, -1, -1, -1, -1]),
        captain('Lynx', [1, 1, 1, -1, -1]),
        captain('Bear', [1, 1, 1], 0),
      ],
      '2027',
      'Ancient',
    );
    expect(rows.map(r => [r.rank, r.name, r.rate, r.enough])).toEqual([
      [1, 'Lynx', 60, true],
      [2, 'Wolf', 20, true],
      [3, 'Otter', 100, false],
    ]);
  });
});
