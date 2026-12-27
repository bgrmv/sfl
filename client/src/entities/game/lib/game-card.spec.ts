import type { IGameDTO } from '../model/game';
import { describe, expect, it } from 'vitest';
import { gameCard } from './game-card';

const names = new Map([
  ['a', 'Otter'],
  ['b', 'Wolf'],
  ['c', 'Lynx'],
]);
const stat = (playerId: string, teamId: string, over = {}) => ({
  playerId,
  teamId,
  goalsByFoot: 0,
  goalsByHead: 0,
  goalsByPenalty: 0,
  goalsByOwn: 0,
  isCaptain: false,
  mvpPlace: null,
  ...over,
});
const goal = (teamId: string, authorId: string, kind = 'goal') => ({
  n: 1,
  kind,
  teamId,
  authorId,
  assistIds: [],
});
const game = (a: number, b: number, over = {}) =>
  ({
    number: 5,
    season: 2027,
    status: 'published',
    playedAt: new Date(2027, 0, 2),
    teams: [
      { id: 'Y', name: 'BMW', color: 'YELLOW' },
      { id: 'R', name: 'HONDA', color: 'RED' },
    ],
    statistics: [
      stat('a', 'Y', { isCaptain: true }),
      stat('b', 'R', { isCaptain: true }),
    ],
    metadata: {
      scoreFirstDraft: a,
      scoreSecondDraft: b,
      captainFirstDraft: 'a',
      captainSecondDraft: 'b',
    },
    ...over,
  }) as unknown as IGameDTO;

describe('gameCard: a game for the views of the games page (S10.181)', () => {
  it('the first draft comes first in the colour of its own team', () => {
    const card = gameCard(
      game(1, 2, {
        metadata: {
          scoreFirstDraft: 1,
          scoreSecondDraft: 2,
          captainFirstDraft: 'b',
          captainSecondDraft: 'a',
        },
      }),
      names,
    );
    expect(card.sides.map(s => [s.label, s.color, s.score])).toEqual([
      ['Team Wolf', 'var(--sfl-team-red)', 1],
      ['Team Otter', 'var(--sfl-team-yellow)', 2],
    ]);
    expect(card.sides[0].ink).toBe('var(--sfl-on-team-red)');
    expect(card.winner).toBe(1);
  });

  it('names the scorers with the kinds of their goals; an own goal stands at the other team', () => {
    const card = gameCard(
      game(5, 1, {
        statistics: [
          stat('a', 'Y', { goalsByHead: 1, goalsByPenalty: 1 }),
          stat('c', 'Y', { goalsByHead: 1, goalsByOwn: 1 }),
          stat('b', 'R'),
        ],
      }),
      names,
    );
    expect(card.sides[0].scorers).toBe(
      'Otter ×2 (1\u00A0header, 1\u00A0pen.), Lynx (header)',
    );
    expect(card.sides[1].scorers).toBe('Lynx (own goal)');
  });

  it('a comeback from two goals behind is named by the score of the worst moment', () => {
    const card = gameCard(
      game(4, 3, {
        events: [
          goal('Y', 'a'),
          goal('R', 'b'),
          goal('R', 'b', 'head'),
          goal('Y', 'a', 'head'),
          goal('Y', 'a'),
        ],
      }),
      names,
    );
    expect(card.comeback).toBe(2);
    expect(card.note).toBe('Comeback from 1:3');
    expect(card.course.map(s => s.lead)).toEqual([1, 0, -2, 0, 1]);
  });

  it.each([
    [2, 2, 'Draw'],
    [0, 0, 'Draw'],
    [3, 0, 'Clean sheet'],
    [3, 1, ''],
  ])('%i:%i is remembered as «%s»', (a, b, note) => {
    expect(gameCard(game(a, b), names).note).toBe(note);
  });

  it('an order that does not give the score is not shown as a course', () => {
    const card = gameCard(
      game(3, 0, { events: [goal('Y', 'a')], halfTimeAfter: 1 }),
      names,
    );
    expect(card.course).toEqual([]);
    expect(card.halfTimeAfter).toBeNull();
  });
});
