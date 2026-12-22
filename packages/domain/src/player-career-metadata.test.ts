import { METADATA_DEFAULT, RATING_SYSTEM_DEFAULT } from './metadata.js';
import {
  accumulatePlayerCareerMetadata,
  calculateCareerAncientRatingSystem,
  calculateCareerPositionalRatingSystem,
} from './player-career-metadata.js';

describe('player-career-metadata', () => {
  describe('calculateCareerAncientRatingSystem', () => {
    it('should count career anctientRatingSystem properly', () => {
      expect(
        calculateCareerAncientRatingSystem(RATING_SYSTEM_DEFAULT, {
          plusMinus: 1,
          lastResult: 1,
          totalPoints: 3,
        }),
      ).toEqual({
        plusMinus: 1,
        lastResult: 1,
        totalPoints: 3,
      });
    });
  });

  describe('calculateCareerPositionalRatingSystem', () => {
    it('should count career positionalRatingSystem properly', () => {
      expect(
        calculateCareerPositionalRatingSystem(
          RATING_SYSTEM_DEFAULT,
          RATING_SYSTEM_DEFAULT,
        ),
      ).toEqual({
        plusMinus: 0,
        lastResult: 0,
        totalPoints: 0,
      });
    });
  });

  describe('the positional system from S26/27 only (S10.133)', () => {
    const old = { ...METADATA_DEFAULT, totalGames: 3 };
    const positional = {
      ...METADATA_DEFAULT,
      totalGames: 2,
      positionalRatingSystem: {
        plusMinus: 2,
        lastResult: 1,
        totalPoints: 7,
        gamesOutcomes: ['W', 'D'] as ('W' | 'D')[],
      },
    };

    it('a career of seasons before S26/27 has no positional block', () => {
      const career = accumulatePlayerCareerMetadata(
        accumulatePlayerCareerMetadata(METADATA_DEFAULT, old),
        old,
      );
      expect(career).not.toHaveProperty('positionalRatingSystem');
    });

    it('a career sums the positional block of the seasons that have it only', () => {
      const career = accumulatePlayerCareerMetadata(
        accumulatePlayerCareerMetadata(METADATA_DEFAULT, old),
        positional,
      );
      expect(career.totalGames).toBe(5);
      expect(career.positionalRatingSystem).toMatchObject({
        plusMinus: 2,
        lastResult: 1,
        totalPoints: 7,
        gamesOutcomes: ['W', 'D'],
      });
    });
  });
});
