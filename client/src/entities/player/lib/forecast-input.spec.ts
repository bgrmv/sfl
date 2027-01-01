import { describe, expect, it } from 'vitest';
import { knownForm, knownForms, periodForm } from './forecast-input';

const rating = (totalPoints: number, over = {}) => ({
  totalPoints,
  lastResult: 0,
  plusMinus: 0,
  ...over,
});
const player = (
  id: string,
  seasons: Record<
    number,
    { games: number; ancient: number; positional?: object }
  > = {},
) => ({
  id,
  displayName: id,
  metadata: {
    bySeason: Object.fromEntries(
      Object.entries(seasons).map(([season, s]) => [
        season,
        {
          totalGames: s.games,
          ancientRatingSystem: rating(s.ancient),
          ...(s.positional ? { positionalRatingSystem: s.positional } : {}),
        },
      ]),
    ),
  },
});

const NONE = { games: 0, points: 0, injured: 0 };

describe('what the forecast knows of a player (S10.147, S10.236)', () => {
  const p = player('a', {
    2025: { games: 50, ancient: 500 },
    2026: { games: 40, ancient: 90 },
    2027: {
      games: 4,
      ancient: 10,
      positional: rating(11, {
        gamesOutcomes: ['W', 'W', 'L', 'W'],
        gamesInjured: [1],
      }),
    },
  });

  it('the whole previous season and the games of this one, nothing older', () => {
    expect(knownForm(p, 2027, 'Ancient')).toEqual({
      games: 44,
      points: 100,
      injured: 0,
    });
  });

  it('before the first game of a season it is the previous season alone', () => {
    expect(knownForm(p, 2028, 'Ancient')).toEqual({
      games: 4,
      points: 10,
      injured: 0,
    });
  });

  it('Positional: only its games (from S26/27) and its injuries', () => {
    expect(knownForm(p, 2027, 'Positional')).toEqual({
      games: 4,
      points: 11,
      injured: 1,
    });
  });

  it('a player without those seasons has no history', () => {
    expect(knownForm(player('b'), 2027, 'Ancient')).toEqual(NONE);
    expect(knownForm({ id: 'c', displayName: 'c' }, 2027, 'Ancient')).toEqual(
      NONE,
    );
  });

  it('the forms of everybody, for the league mean', () => {
    expect(knownForms([p, player('b')], 2028, 'Ancient')).toEqual([
      { games: 4, points: 10, injured: 0 },
      NONE,
    ]);
  });

  it('the form of a period reads that season only (S10.152)', () => {
    expect(periodForm(p, '2026', 'Ancient')).toEqual({
      games: 40,
      points: 90,
      injured: 0,
    });
  });
});
