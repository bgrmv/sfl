// Two players side by side (GLOSSARY «Личные встречи», «Вместе и друг против друга», S10.59)
import {
  METADATA_BY_GAME_DEFAULT,
  METADATA_COMMON_TOTALS_GAME_DEFAULT,
} from './metadata.js';
import { comparePlayers, type CompareGameInput } from './players-compare.js';

const row = (first: boolean, over: object = {}) =>
  ({
    ...METADATA_BY_GAME_DEFAULT,
    ...METADATA_COMMON_TOTALS_GAME_DEFAULT,
    asFirstDraft: first,
    asSecondDraft: !first,
    ancient: { totalPoints: 0, plusMinus: 0, lastResult: 0 },
    positional: { totalPoints: 0, plusMinus: 0, lastResult: 0 },
    ...over,
  }) as any;

let number = 0;
/** A game by its score; the first of each squad is its captain. */
const game = (
  [scoreFirstDraft, scoreSecondDraft]: [number, number],
  first: string[],
  second: string[],
  over: Record<string, object> = {},
  season = 2027,
): CompareGameInput => {
  const outcome = (own: number, other: number) => ({
    hasWon: own > other,
    hasDraw: own === other,
    hasLose: own < other,
  });
  return {
    id: `g${++number}`,
    season,
    number,
    playedAt: '2026-12-05T00:00:00.000Z',
    metadata: {
      scoreFirstDraft,
      scoreSecondDraft,
      captainFirstDraft: first[0],
      captainSecondDraft: second[0],
      players: Object.fromEntries([
        ...first.map(id => [
          id,
          row(true, {
            ...outcome(scoreFirstDraft, scoreSecondDraft),
            ...over[id],
          }),
        ]),
        ...second.map(id => [
          id,
          row(false, {
            ...outcome(scoreSecondDraft, scoreFirstDraft),
            ...over[id],
          }),
        ]),
      ]),
    },
  };
};
const transfer = { asFirstDraft: true, asSecondDraft: true, asDual: true };
const NONE = { games: 0, won: 0, draws: 0, lost: 0 };

describe('comparePlayers: together and against each other', () => {
  const games = [
    game([3, 1], ['c1', 'anna'], ['c2', 'wolf']),
    // The sides change places: Wolf is in the first team and wins
    game([5, 2], ['c1', 'wolf'], ['c2', 'anna']),
    game([4, 4], ['c1', 'anna'], ['c2', 'wolf']),
    game([2, 0], ['c1', 'anna', 'wolf'], ['c2']),
    game([2, 6], ['c1', 'anna', 'wolf'], ['c2']),
    game([9, 0], ['c1', 'anna'], ['c2']),
  ];

  it('counts who beat whom by the score and how they played in one team', () => {
    const { against, together } = comparePlayers(
      games,
      ['anna', 'wolf'],
      'ancient',
    );
    expect(against).toEqual({ games: 3, won: 1, draws: 1, lost: 1 });
    expect(together).toEqual({ games: 2, won: 1, draws: 0, lost: 1 });
  });

  it('changing places mirrors the meetings and keeps the games together', () => {
    const uneven = [...games, game([1, 0], ['c1', 'anna'], ['c2', 'wolf'])];
    const one = comparePlayers(uneven, ['anna', 'wolf'], 'ancient');
    const other = comparePlayers(uneven, ['wolf', 'anna'], 'ancient');
    expect(one.against).toEqual({ games: 4, won: 2, draws: 1, lost: 1 });
    expect(other.against).toEqual({ games: 4, won: 1, draws: 1, lost: 2 });
    expect(other.together).toEqual(one.together);
  });

  it('an injury does not change who won the game', () => {
    const injured = { positional: { outcome: 'I' } };
    const met = [
      game([3, 1], ['c1', 'anna'], ['c2', 'wolf'], { anna: injured }),
    ];
    expect(
      comparePlayers(met, ['anna', 'wolf'], 'positional').against,
    ).toMatchObject({ games: 1, won: 1 });
  });

  it('leaves out a game where one of the two changed the team', () => {
    const met = [
      game([3, 1], ['c1', 'anna'], ['c2', 'wolf'], { wolf: transfer }),
      game([3, 1], ['c1', 'anna'], ['c2', 'wolf'], { anna: transfer }),
    ];
    expect(comparePlayers(met, ['anna', 'wolf'], 'ancient')).toMatchObject({
      against: NONE,
      together: NONE,
      last: [],
    });
  });

  it('the positional system has only its own games', () => {
    const old = game(
      [3, 1],
      ['c1', 'anna'],
      ['c2', 'wolf'],
      { anna: { positional: null }, wolf: { positional: null } },
      2026,
    );
    const met = [old, game([0, 1], ['c1', 'anna'], ['c2', 'wolf'])];
    const of = (system: 'ancient' | 'positional') =>
      comparePlayers(met, ['anna', 'wolf'], system).against.games;
    expect([of('ancient'), of('positional')]).toEqual([2, 1]);
  });

  it('the last five games of the two, the newest first, the score from their side', () => {
    const { last } = comparePlayers(
      [...games].reverse(),
      ['anna', 'wolf'],
      'ancient',
    );
    expect(last).toHaveLength(5);
    expect(last[0]).toEqual({
      id: games[4].id,
      season: 2027,
      number: games[4].number,
      playedAt: '2026-12-05T00:00:00.000Z',
      together: true,
      scoreA: 2,
      scoreB: 6,
    });
    // Anna was in the second team: her two goals go first
    expect(last.at(-2)).toMatchObject({
      together: false,
      scoreA: 2,
      scoreB: 5,
    });
    const more = [...games, game([1, 0], ['c1', 'anna'], ['c2', 'wolf'])];
    expect(
      comparePlayers(more, ['anna', 'wolf'], 'ancient').last.map(g => g.id),
    ).not.toContain(games[0].id);
  });
});

describe('comparePlayers: two captains', () => {
  const games = [
    game([3, 1], ['anna'], ['wolf']),
    game([2, 2], ['wolf'], ['anna']),
    game([4, 0], ['anna'], ['c2', 'wolf']),
    game([1, 2], ['wolf', 'anna'], ['c2']),
  ];
  const { captains } = comparePlayers(games, ['anna', 'wolf'], 'ancient');

  it('a meeting is a game both of them captained', () => {
    expect(captains.meetings).toEqual({ games: 2, won: 1, draws: 1, lost: 0 });
    expect(captains.last.map(g => g.id)).toEqual([games[1].id, games[0].id]);
  });

  it('the results of each by the draft, with the goals of the team', () => {
    expect(captains.a).toEqual({
      first: { games: 2, won: 2, draws: 0, lost: 0 },
      second: { games: 1, won: 0, draws: 1, lost: 0 },
      goalsFor: 9,
      goalsAgainst: 3,
    });
    expect(captains.b).toEqual({
      first: { games: 2, won: 0, draws: 1, lost: 1 },
      second: { games: 1, won: 0, draws: 0, lost: 1 },
      goalsFor: 4,
      goalsAgainst: 7,
    });
  });

  it('who never led a team has zeros', () => {
    expect(
      comparePlayers(games, ['nobody', 'wolf'], 'ancient').captains,
    ).toMatchObject({
      meetings: NONE,
      last: [],
      a: { first: NONE, second: NONE, goalsFor: 0, goalsAgainst: 0 },
    });
  });
});
