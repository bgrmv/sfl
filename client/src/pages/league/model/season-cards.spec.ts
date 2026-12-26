import type { PlayerLike } from '@entities/player';
import { describe, expect, it } from 'vitest';
import { seasonCards } from './season-cards';

interface Numbers {
  games?: number;
  points?: number;
  positional?: number;
  goals?: number;
  assists?: number;
  mvp?: number;
}

const season = (id: string, n: Numbers) => ({
  totalGames: n.games ?? 1,
  gamesIds: Array.from({ length: n.games ?? 1 }, (_, i) => `${id}-${i}`),
  gamesResults: [],
  totalGoals: n.goals ?? 0,
  totalGoalsByOwn: 0,
  totalAssists: n.assists ?? 0,
  totalMvp: n.mvp ?? 0,
  ancientRatingSystem: { plusMinus: 0, totalPoints: n.points ?? 0 },
  ...(n.positional === undefined
    ? {}
    : {
        positionalRatingSystem: { plusMinus: 0, totalPoints: n.positional },
      }),
});

const player = (
  displayName: string,
  seasons: Record<number, Numbers>,
): PlayerLike => ({
  id: displayName,
  displayName,
  metadata: {
    bySeason: Object.fromEntries(
      Object.entries(seasons).map(([key, n]) => [key, season(key, n)]),
    ),
  },
});

const TODAY = new Date('2026-12-26T12:00:00Z');
const cards = (
  players: PlayerLike[],
  system: 'Ancient' | 'Positional' = 'Ancient',
  today = TODAY,
) => seasonCards(players, [], system, today);

describe('the cards of the seasons (S10.193)', () => {
  it('one card a season, the newest first; the one of today goes on', () => {
    const got = cards([
      player('Wolf', { 2026: { games: 3 }, 2027: { games: 2 } }),
    ]);
    expect(got.map(c => [c.label, c.goesOn, c.games])).toEqual([
      ['S26/27', true, '2 of 52'],
      ['S25/26', false, '3'],
    ]);
  });

  it('a season is over after its last Saturday, not on 1 December', () => {
    const wolf = [player('Wolf', { 2026: {} })];
    expect(cards(wolf, 'Ancient', new Date('2026-11-27'))[0].goesOn).toBe(true);
    expect(cards(wolf, 'Ancient', new Date('2026-12-01'))[0].goesOn).toBe(
      false,
    );
  });

  it('equal points share the first place: more goals first, the others by name', () => {
    const [card] = cards([
      player('Otter', { 2026: { points: 5 } }),
      player('Wolf', { 2026: { points: 5, goals: 2 } }),
      player('Lynx', { 2026: { points: 4 } }),
    ]);
    expect(card.leader?.name).toBe('Wolf');
    expect(card.points).toBe('5 points');
    expect(card.equal.shown.map(p => p.name)).toEqual(['Otter']);
  });

  it('names at most three equal ones and counts the rest', () => {
    const [card] = cards(
      ['Ant', 'Bee', 'Cat', 'Dog', 'Elk', 'Fox'].map(name =>
        player(name, { 2026: { points: 1 } }),
      ),
    );
    expect(card.points).toBe('1 point');
    expect(card.equal.shown.map(p => p.name)).toEqual(['Bee', 'Cat', 'Dog']);
    expect(card.equal.more).toBe(2);
  });

  it('the best of the season; nobody is the best with nothing', () => {
    const [card] = cards([
      player('Wolf', { 2026: { goals: 4, assists: 1, games: 2 } }),
      player('Otter', { 2026: { goals: 4, assists: 3 } }),
    ]);
    expect(
      card.bests.map(b => [
        b.title,
        b.people.shown.map(p => p.name).join(),
        b.value,
      ]),
    ).toEqual([
      ['Top scorer', 'Otter,Wolf', 4],
      ['Most assists', 'Otter', 3],
      ['Most games', 'Wolf', 2],
    ]);
  });

  it('an older season keeps the ancient system and says so', () => {
    const got = cards(
      [
        player('Wolf', {
          2026: { points: 3 },
          2027: { points: 1, positional: 7.5 },
        }),
      ],
      'Positional',
    );
    expect(got.map(c => c.points)).toEqual(['7.5 points', '3 points']);
    expect(got.map(c => c.ancientOnly)).toEqual([false, true]);
  });

  it('the drafts are of the same season; without an answer there are none', () => {
    const drafts = { season: 2026, first: 2, draws: 1, second: 3 };
    const got = seasonCards(
      [player('Wolf', { 2026: {}, 2027: {} })],
      [drafts],
      'Ancient',
      TODAY,
    );
    expect(got.map(c => c.drafts)).toEqual([null, drafts]);
  });
});
