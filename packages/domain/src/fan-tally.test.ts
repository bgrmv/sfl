import { describe, expect, it } from 'vitest';

import { fanGamesIn, fanTallies, rankFans } from './fan-tally.js';

describe('fanTallies (GLOSSARY: Болельщик, S10.141)', () => {
  const games = [
    { season: 2025, fanIds: ['ann', 'bob'] },
    { season: 2026, fanIds: ['ann'] },
    { season: 2026, fanIds: ['ann', 'ann'] },
    { season: 2026 },
    { season: 2026, fanIds: null },
  ];

  it('counts the games of each person by season and over the career, a game once', () => {
    const tallies = fanTallies(games);
    expect(tallies.get('ann')).toEqual({
      career: 3,
      seasons: { 2025: 1, 2026: 2 },
    });
    expect(tallies.get('bob')).toEqual({ career: 1, seasons: { 2025: 1 } });
    expect(tallies.has('eve')).toBe(false);
  });

  it('only the people asked for, when asked', () => {
    expect([...fanTallies(games, ['bob']).keys()]).toEqual(['bob']);
  });

  it('the games of a season; none for a season or a person without games', () => {
    const ann = fanTallies(games).get('ann');
    expect(fanGamesIn(ann, 2026)).toBe(2);
    expect(fanGamesIn(ann, 2024)).toBe(0);
    expect(fanGamesIn(undefined, 2026)).toBe(0);
  });
});

describe('rankFans: the best fans (S10.141)', () => {
  const tallies = fanTallies([
    { season: 2025, fanIds: ['bob', 'cid'] },
    { season: 2025, fanIds: ['bob'] },
    { season: 2026, fanIds: ['ann', 'cid'] },
    { season: 2026, fanIds: ['ann'] },
    { season: 2026, fanIds: ['ann'] },
  ]);

  it('over the career: the most games first, a tie by the id', () => {
    expect(rankFans(tallies)).toEqual([
      { userId: 'ann', games: 3 },
      { userId: 'bob', games: 2 },
      { userId: 'cid', games: 2 },
    ]);
  });

  it('in a season: only those who came in it', () => {
    expect(rankFans(tallies, 2025)).toEqual([
      { userId: 'bob', games: 2 },
      { userId: 'cid', games: 1 },
    ]);
    expect(rankFans(tallies, 2024)).toEqual([]);
  });
});
