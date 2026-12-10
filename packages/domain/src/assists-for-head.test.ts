// An assist before a goal by head is worth 2 (GLOSSARY, decision of the owner 2026-11-17, S10.27).
// The order of the goals says which assists they were: without it an assist is 1.
import { describe, expect, it } from 'vitest';

import {
  calculateGameMetadata,
  calculatePlayerGameResultMetadata,
  type GameInput,
} from './game-metadata.js';
import { applyGame } from './player-season-metadata.js';
import { METADATA_DEFAULT } from './metadata.js';

const stat = (playerId: string, teamId: string, over = {}) => ({
  playerId,
  teamId,
  isCaptain: ['a', 'x'].includes(playerId),
  position: null,
  ...over,
});

// a scores with the head after the assist of b, scores with the leg after the assist of c
const base: GameInput = {
  teams: [{ id: 'T1' }, { id: 'T2' }],
  statistics: [
    stat('a', 'T1', { goalsByHead: 1, goalsByFoot: 1 }),
    stat('b', 'T1', { assists: 1 }),
    stat('c', 'T1', { assists: 1 }),
    stat('x', 'T2', {}),
  ],
};
const events = [
  { kind: 'head' as const, teamId: 'T1', authorId: 'a', assistIds: ['b'] },
  { kind: 'goal' as const, teamId: 'T1', authorId: 'a', assistIds: ['c'] },
];

const result = (playerId: string, game: GameInput) =>
  calculatePlayerGameResultMetadata(playerId, {
    ...game,
    metadata: calculateGameMetadata(game),
  });

describe('an assist before a goal by head', () => {
  it('weighs 2 for the assister, an assist before a foot goal stays 1', () => {
    const game = { ...base, events };

    expect(result('b', game).totalPoints).toBe(2);
    expect(result('c', game).totalPoints).toBe(1);
    expect(result('b', game).totalAssistsForHead).toBe(1);
    expect(result('c', game).totalAssistsForHead).toBeUndefined();
  });

  it('is 1 without the order of the goals: nothing changes for a game without events', () => {
    expect(result('b', base).totalPoints).toBe(1);
    expect(result('b', base).totalAssistsForHead).toBeUndefined();
  });

  it('the points of the author and of the game do not change but the game counts the extra point', () => {
    const plain = result('a', base);
    const withEvents = result('a', { ...base, events });

    expect(withEvents.totalPoints).toBe(plain.totalPoints);
    expect(
      calculateGameMetadata({ ...base, events }).totalPoints,
    ).toBe(calculateGameMetadata(base).totalPoints + 1);
  });

  it('an assist before a penalty or an own goal is 1', () => {
    const game: GameInput = {
      teams: base.teams,
      statistics: [
        stat('a', 'T1', { goalsByPenalty: 1 }),
        stat('b', 'T1', { assists: 1 }),
        stat('x', 'T2', { goalsByOwn: 0 }),
      ],
      events: [
        { kind: 'penalty', teamId: 'T1', authorId: 'a', assistIds: ['b'] },
      ],
    };

    expect(result('b', game).totalPoints).toBe(1);
  });

  it('counts the extra point in both rating systems of the season', () => {
    const input = result('b', { ...base, events });
    const season = applyGame(
      METADATA_DEFAULT,
      { ...input, hasWon: false, hasLose: false, hasDraw: true } as never,
      {
        id: 'g1',
        metadata: {
          scoreFirstDraft: 2,
          scoreSecondDraft: 0,
          captainFirstDraft: 'a',
          captainSecondDraft: 'x',
        } as never,
      },
    );

    expect(season.ancientRatingSystem.totalPoints).toBe(2);
    expect(season.positionalRatingSystem.totalPoints).toBeGreaterThanOrEqual(2);
  });
});
