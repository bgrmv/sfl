// The games a player was injured in (GLOSSARY «Травма»): a mark of the positional system
// beside the outcome of the game, whatever the outcome (owner 2026-12-22).
import { describe, expect, it } from 'vitest';

import {
  calculateGameMetadata,
  calculatePlayerGameResultMetadata,
  type GameInput,
} from './game-metadata.js';
import { METADATA_DEFAULT } from './metadata.js';
import { systemOutcomesOf } from './outcomes.js';
import { accumulatePlayerCareerMetadata } from './player-career-metadata.js';
import {
  accumulatePlayerSeasonMetadata,
  rebuildGameSequence,
} from './player-season-metadata.js';

const gameOf = (injuredInHalf: 1 | 2 | null): GameInput => ({
  season: 2027,
  teams: [{ id: 'T1' }, { id: 'T2' }],
  statistics: [
    {
      playerId: 'p',
      teamId: 'T1',
      goalsByFoot: 1,
      isCaptain: true,
      injuredInHalf,
      position: 'DEF',
      halves: [
        { position: 'DEF' },
        injuredInHalf === 1 ? null : { position: 'DEF' },
      ],
    } as any,
    { playerId: 'x', teamId: 'T2', position: 'FWD', isCaptain: true } as any,
  ],
});

const result = (game: GameInput) =>
  calculatePlayerGameResultMetadata('p', {
    ...game,
    metadata: calculateGameMetadata(game),
  });

describe('injury marks', () => {
  it('a game keeps the half of the injury; none, no field', () => {
    expect(result(gameOf(2)).injuredInHalf).toBe(2);
    expect('injuredInHalf' in result(gameOf(null))).toBe(false);
  });

  it('the outcomes of a season list the injured games by their place, none when none', () => {
    expect(systemOutcomesOf(['W', 'L', 'W'], [1])).toMatchObject({
      gamesOutcomes: ['W', 'L', 'W'],
      gamesInjured: [1],
    });
    expect('gamesInjured' in systemOutcomesOf(['W'], [])).toBe(false);
  });

  it('a season marks the injured games in the positional system only', () => {
    const season = (id: string, game: GameInput, original = METADATA_DEFAULT) =>
      accumulatePlayerSeasonMetadata(
        original,
        result(game) as any,
        {
          id,
          metadata: calculateGameMetadata(game),
        } as any,
      );
    const one = season('g1', gameOf(null));
    const two = season('g2', gameOf(2), one);
    expect(two.positionalRatingSystem?.gamesOutcomes).toHaveLength(2);
    expect(two.positionalRatingSystem?.gamesInjured).toEqual([1]);
    expect(two.ancientRatingSystem.gamesInjured).toBeUndefined();
  });

  it('a career moves the marks of a later season by the games before it', () => {
    const first = {
      ...METADATA_DEFAULT,
      positionalRatingSystem: {
        plusMinus: 0,
        lastResult: 0,
        totalPoints: 0,
        ...systemOutcomesOf(['W', 'I'], [1]),
      },
    };
    const second = {
      ...METADATA_DEFAULT,
      positionalRatingSystem: {
        plusMinus: 0,
        lastResult: 0,
        totalPoints: 0,
        ...systemOutcomesOf(['L', 'W'], [0]),
      },
    };
    expect(
      accumulatePlayerCareerMetadata(first as any, second as any)
        .positionalRatingSystem?.gamesInjured,
    ).toEqual([1, 2]);
  });

  it('a season built again from its games marks them again, the stale marks go', () => {
    const played = (injuredInHalf?: 1 | 2) =>
      ({
        hasWon: true,
        positional: {
          totalPoints: 1,
          plusMinus: 1,
          lastResult: 1,
          outcome: 'W',
        },
        ...(injuredInHalf ? { injuredInHalf } : {}),
      }) as any;
    const stale = {
      ...METADATA_DEFAULT,
      positionalRatingSystem: {
        plusMinus: 0,
        lastResult: 0,
        totalPoints: 0,
        ...systemOutcomesOf(['W', 'W'], [0]),
      },
    };
    const rebuilt = rebuildGameSequence(
      stale as any,
      [
        { id: 'g1', player: played(), metadata: {} },
        { id: 'g2', player: played(1), metadata: {} },
      ] as any,
    );
    expect(rebuilt.positionalRatingSystem?.gamesInjured).toEqual([1]);
    const clean = rebuildGameSequence(
      stale as any,
      [{ id: 'g1', player: played(), metadata: {} }] as any,
    );
    expect(clean.positionalRatingSystem?.gamesInjured).toBeUndefined();
  });
});
