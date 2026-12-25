import { describe, expect, it } from 'vitest';
import {
  comebackFrom,
  leadChanges,
  longestRun,
  mvpTally,
  scoreTimeline,
  seasonRecords,
  worstScore,
} from './game-course.js';

const goal = (teamId: string, kind = 'goal') => ({
  kind: kind as 'goal',
  teamId,
  authorId: 'p',
  assistIds: [],
});
const course = (goals: string) =>
  scoreTimeline(
    [...goals].map(t => goal(t)),
    ['A', 'B'],
    null,
  );

describe('scoreTimeline: the course of the score (S10.150)', () => {
  it('a header weighs 2, an own goal counts for the team of the goal', () => {
    expect(
      scoreTimeline(
        [goal('A', 'head'), goal('B', 'own'), goal('B', 'penalty')],
        ['A', 'B'],
        null,
      ).map(s => [s.a, s.b, s.side, s.weight]),
    ).toEqual([
      [2, 0, 0, 2],
      [2, 1, 1, 1],
      [2, 2, 1, 1],
    ]);
  });

  it('the half of a goal comes from the half-time; without it no goal has a half', () => {
    const two = [goal('A'), goal('B')];
    const halves = (after: number | null) =>
      scoreTimeline(two, ['A', 'B'], after).map(s => s.half);
    expect(halves(1)).toEqual([1, 2]);
    expect(halves(0)).toEqual([2, 2]);
    expect(halves(2)).toEqual([1, 1]);
    expect(halves(null)).toEqual([null, null]);
  });

  it('a game without goals has no steps', () => {
    expect(scoreTimeline([], ['A', 'B'], 0)).toEqual([]);
  });
});

describe('comebackFrom: how far behind the winner was (S10.181)', () => {
  it.each([
    ['AABBB', 2],
    ['BBBAAAA', 3],
    ['ABB', 1],
    ['AAB', 0],
    ['AABB', 0],
    ['', 0],
  ])('%s: %i', (goals, size) => {
    expect(comebackFrom(course(goals))).toBe(size);
  });
});

describe('worstScore: the score the winner turned (S10.182)', () => {
  it.each([
    // The winner first, whichever team it is
    ['AABBBAB', [0, 2]],
    ['BABBAAA', [1, 3]],
    // Of two equal gaps the later one
    ['BABAA', [1, 2]],
    ['AABB', null],
    ['AAB', null],
    ['', null],
  ])('%s', (goals, score) => {
    expect(worstScore(course(goals))).toEqual(score);
  });
});

describe('leadChanges (S10.182)', () => {
  it.each([
    ['ABBAA', 2],
    // A draw between takes the lead from nobody
    ['ABAB', 0],
    ['AAA', 0],
    ['', 0],
  ])('%s: %i', (goals, times) => {
    expect(leadChanges(course(goals))).toBe(times);
  });

  it('a header turns the score at once', () => {
    const steps = scoreTimeline(
      [goal('A'), goal('B', 'head')],
      ['A', 'B'],
      null,
    );
    expect(leadChanges(steps)).toBe(1);
  });
});

describe('longestRun: goals in a row of one team (S10.182)', () => {
  it('the longest one, the first of equal ones; a header is one goal', () => {
    expect(longestRun(course('ABBBA'))).toEqual({ side: 1, goals: 3 });
    expect(longestRun(course('AABB'))).toEqual({ side: 0, goals: 2 });
    expect(longestRun(course(''))).toBeNull();
    const header = scoreTimeline([goal('A', 'head')], ['A', 'B'], null);
    expect(longestRun(header)).toEqual({ side: 0, goals: 1 });
  });
});

describe('seasonRecords (S10.181)', () => {
  const g = (n: number, a: number, b: number, comeback = 0) => ({
    n,
    score: [a, b] as const,
    comeback,
  });

  it('the biggest win, the best comeback and the highest score', () => {
    const r = seasonRecords([g(1, 5, 3, 3), g(2, 3, 3), g(3, 0, 7)]);
    expect(r.biggestWin?.n).toBe(3);
    expect(r.comeback?.n).toBe(1);
    expect(r.highestScore?.n).toBe(1);
  });

  it('a repeated record stays with the first one', () => {
    const r = seasonRecords([g(1, 4, 0, 1), g(2, 0, 4, 1)]);
    expect([r.biggestWin?.n, r.comeback?.n, r.highestScore?.n]).toEqual([
      1, 1, 1,
    ]);
  });

  it('no games, only goalless draws: no records', () => {
    const none = { biggestWin: null, comeback: null, highestScore: null };
    expect(seasonRecords([])).toEqual(none);
    expect(seasonRecords([g(1, 0, 0)])).toEqual(none);
  });
});

describe('mvpTally (S10.181)', () => {
  it('goes by gold, silver, bronze, then by the number of times', () => {
    const rows = mvpTally([
      { playerId: 'silver', place: 2 },
      { playerId: 'silver', place: 2 },
      { playerId: 'gold', place: 1 },
      { playerId: 'often', place: null },
      { playerId: 'often' },
      { playerId: 'once' },
    ]);
    expect(rows.map(r => [r.playerId, r.total, r.medals])).toEqual([
      ['gold', 1, [1, 0, 0]],
      ['silver', 2, [0, 2, 0]],
      ['often', 2, [0, 0, 0]],
      ['once', 1, [0, 0, 0]],
    ]);
  });
});
