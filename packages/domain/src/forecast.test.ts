import { describe, expect, it } from 'vitest';

import {
  FORECAST_PRIOR_GAMES,
  FORECAST_SCALE,
  exposureOf,
  expectedPercent,
  gameShare,
  leagueMean,
  matchPercent,
  playerStrength,
  realPercent,
  teamGamePoints,
  type CareerForm,
  type ForecastPlayer,
} from './forecast.js';
import type { GameInput } from './game-metadata.js';

const form = (games: number, points: number, injured = 0): CareerForm => ({
  games,
  points,
  injured,
});
const squad = (teamId: string, ...forms: CareerForm[]): ForecastPlayer[] =>
  forms.map(f => ({ teamId, form: f, share: 1 }));

describe('exposure (GLOSSARY: Экспозиция)', () => {
  it('a game is 1, a game with an injury half of it', () => {
    expect(exposureOf(form(10, 0))).toBe(10);
    expect(exposureOf(form(10, 0, 2))).toBe(9);
  });

  it('the share of a row in this game: a transfer half for each team, an injury by its half', () => {
    expect(gameShare({}, 'ancient')).toBe(1);
    expect(gameShare({ isDual: true }, 'ancient')).toBe(0.5);
    expect(gameShare({ isDual: true }, 'positional')).toBe(0.5);
    // ANCIENT knows no injuries
    expect(gameShare({ injuredInHalf: 1 }, 'ancient')).toBe(1);
    expect(gameShare({ injuredInHalf: 1 }, 'positional')).toBe(0.25);
    expect(gameShare({ injuredInHalf: 2 }, 'positional')).toBe(0.75);
  });
});

describe('playerStrength (GLOSSARY: Сила игрока)', () => {
  it('a player without history is the league mean', () => {
    expect(playerStrength(form(0, 0), 2)).toBe(2);
  });

  it('few games pull to the mean, many games to his own points per game', () => {
    const k = FORECAST_PRIOR_GAMES;
    expect(playerStrength(form(2, 10), 2)).toBeCloseTo((10 + k * 2) / (2 + k));
    expect(playerStrength(form(200, 600), 2)).toBeCloseTo(
      (600 + k * 2) / (200 + k),
    );
  });

  it('points of the positional system may be negative: the strength too', () => {
    expect(playerStrength(form(20, -40), 0)).toBeLessThan(0);
  });

  it('the league mean is the points over the exposure of everybody', () => {
    expect(leagueMean([form(10, 20), form(10, 0, 4)])).toBeCloseTo(20 / 18);
    expect(leagueMean([])).toBe(0);
  });
});

describe('matchPercent: one curve for the forecast and the reality', () => {
  it('no difference is 50, the sign gives the side, the two make 100', () => {
    expect(matchPercent(0, 'ancient')).toBe(50);
    expect(matchPercent(3, 'ancient')).toBeGreaterThan(50);
    expect(matchPercent(3, 'ancient') + matchPercent(-3, 'ancient')).toBe(100);
  });

  it('a difference of one scale is about 73%', () => {
    expect(matchPercent(FORECAST_SCALE.ancient, 'ancient')).toBe(73);
    expect(matchPercent(FORECAST_SCALE.positional, 'positional')).toBe(73);
  });

  it('never a verdict: an enormous difference stays inside 1–99', () => {
    expect(matchPercent(1000, 'ancient')).toBe(99);
    expect(matchPercent(-1000, 'ancient')).toBe(1);
  });
});

describe('expectedPercent (GLOSSARY: Прогноз)', () => {
  const ids: [string, string] = ['a', 'b'];

  it('equal squads are 50/50, the swap of the teams mirrors it', () => {
    expect(
      expectedPercent(
        [...squad('a', form(10, 20)), ...squad('b', form(10, 20))],
        ids,
        2,
        'ancient',
      ),
    ).toEqual([50, 50]);
    const strong = [...squad('a', form(20, 80)), ...squad('b', form(20, 20))];
    const [a, b] = expectedPercent(strong, ids, 2, 'ancient');
    expect(a + b).toBe(100);
    expect(a).toBeGreaterThan(50);
    expect(expectedPercent(strong, ['b', 'a'], 2, 'ancient')).toEqual([b, a]);
  });

  it('seven equal players are stronger than six', () => {
    const p = form(10, 20);
    const [a] = expectedPercent(
      [...squad('a', p, p, p, p, p, p, p), ...squad('b', p, p, p, p, p, p)],
      ids,
      2,
      'ancient',
    );
    expect(a).toBeGreaterThan(50);
  });

  it('a transfer counts half for each team: two halves of one player balance out', () => {
    const p = form(10, 30);
    const players: ForecastPlayer[] = [
      ...squad('a', form(10, 20)),
      ...squad('b', form(10, 20)),
      { teamId: 'a', form: p, share: 0.5 },
      { teamId: 'b', form: p, share: 0.5 },
    ];
    expect(expectedPercent(players, ids, 2, 'ancient')).toEqual([50, 50]);
  });

  it('an injured player brings less', () => {
    const p = form(10, 40);
    const whole = expectedPercent(
      [...squad('a', p), ...squad('b', form(10, 20))],
      ids,
      2,
      'positional',
    )[0];
    const injured = expectedPercent(
      [{ teamId: 'a', form: p, share: 0.25 }, ...squad('b', form(10, 20))],
      ids,
      2,
      'positional',
    )[0];
    expect(injured).toBeLessThan(whole);
  });
});

describe('realPercent and teamGamePoints', () => {
  it('the points the teams made in the game, on the same curve', () => {
    expect(realPercent([9, 9], 'ancient')).toEqual([50, 50]);
    const [a, b] = realPercent([9, 5], 'ancient');
    expect([a + b, a > 50]).toEqual([100, true]);
  });

  it('team points: ANCIENT without own goals, POSITIONAL with them and the role bonus', () => {
    const game: GameInput = {
      season: 2026,
      teams: [{ id: 'a' }, { id: 'b' }],
      statistics: [
        {
          playerId: 'p1',
          teamId: 'a',
          goalsByFoot: 1,
          goalsByHead: 1,
          goalsByPenalty: 0,
          goalsByOwn: 0,
          assists: 1,
          position: 'FWD',
        },
        {
          playerId: 'p2',
          teamId: 'b',
          goalsByFoot: 0,
          goalsByHead: 0,
          goalsByPenalty: 0,
          goalsByOwn: 1,
          assists: 0,
          position: 'GK',
        },
      ] as never,
    };
    // a: 1 + 2 + 1 = 4; b: an own goal for a, nothing in ANCIENT
    expect(teamGamePoints(game, 'ancient')).toEqual([4, 0]);
    const [pa, pb] = teamGamePoints(game, 'positional');
    // POSITIONAL: the own goal is −1, the winner gets the bonus of his role, the loser loses it
    expect(pa).toBeGreaterThan(4);
    expect(pb).toBeLessThan(-1);
  });
});
