import { describe, expect, it } from 'vitest';
import { careerForm, careerForms } from './forecast-input';

const player = (
  id: string,
  career?: {
    games: number;
    ancient: number;
    pos?: { games: number; points: number; injured: number[] };
  },
) => ({
  id,
  nickname: id,
  metadata: career && {
    byCareer: {
      totalGames: career.games,
      ancientRatingSystem: {
        totalPoints: career.ancient,
        lastResult: 0,
        plusMinus: 0,
      },
      ...(career.pos
        ? {
            positionalRatingSystem: {
              totalPoints: career.pos.points,
              lastResult: 0,
              plusMinus: 0,
              gamesOutcomes: Array(career.pos.games).fill('W'),
              gamesInjured: career.pos.injured,
            },
          }
        : {}),
    },
  },
});

describe('the career of a player for the forecast (S10.147)', () => {
  it('Ancient: the games and the points of the career, no injuries', () => {
    expect(
      careerForm(player('a', { games: 40, ancient: 90 }), 'Ancient'),
    ).toEqual({ games: 40, points: 90, injured: 0 });
  });

  it('Positional: only its games (from S26/27) and its injuries', () => {
    const p = player('a', {
      games: 40,
      ancient: 90,
      pos: { games: 3, points: 11, injured: [1] },
    });
    expect(careerForm(p, 'Positional')).toEqual({
      games: 3,
      points: 11,
      injured: 1,
    });
  });

  it('a player without a career, or without the positional system, has no history', () => {
    const none = { games: 0, points: 0, injured: 0 };
    expect(careerForm(player('b'), 'Ancient')).toEqual(none);
    expect(
      careerForm(player('a', { games: 40, ancient: 90 }), 'Positional'),
    ).toEqual(none);
  });

  it('the forms of everybody, for the league mean', () => {
    expect(
      careerForms(
        [player('a', { games: 2, ancient: 6 }), player('c')],
        'Ancient',
      ),
    ).toEqual([
      { games: 2, points: 6, injured: 0 },
      { games: 0, points: 0, injured: 0 },
    ]);
  });
});
