import { describe, expect, it } from 'vitest';
import { seasonDrafts } from './season-drafts.js';

const game = (season: number, first: number, second: number) => ({
  season,
  metadata: { scoreFirstDraft: first, scoreSecondDraft: second },
});

describe('seasonDrafts: which draft wins more often (S10.193)', () => {
  it('counts the games of each season by the score, the newest season first', () => {
    expect(
      seasonDrafts([
        game(2026, 3, 1),
        game(2026, 2, 2),
        game(2027, 0, 4),
        game(2026, 5, 4),
        game(2026, 1, 6),
      ]),
    ).toEqual([
      { season: 2027, first: 0, draws: 0, second: 1 },
      { season: 2026, first: 2, draws: 1, second: 1 },
    ]);
  });

  it('a league without games has no seasons', () => {
    expect(seasonDrafts([])).toEqual([]);
  });
});
