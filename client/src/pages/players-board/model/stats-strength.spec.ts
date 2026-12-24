import type { RankingRow } from '@entities/player';
import { describe, expect, it } from 'vitest';
import { strengths, withStrength } from './stats-strength';

const row = (
  id: string,
  games: number,
  points: number,
  injured = 0,
): RankingRow =>
  ({
    id,
    days: games,
    pts: points,
    strengthForm: { games, points, injured },
  }) as RankingRow;

describe('the strength of a player in STATS (S10.152)', () => {
  it('is the expected points per game, pulled to the league mean while the games are few', () => {
    // The league: 30 points in 20 games, a mean of 1.5
    const s = strengths([row('a', 10, 20), row('b', 10, 10)]);
    // a: (20 + 5·1.5) / (10 + 5) = 1.83; b: (10 + 7.5) / 15 = 1.17
    expect(s.get('a')).toBe(1.83);
    expect(s.get('b')).toBe(1.17);
  });

  it('one good game is not a strong player: he stays near the mean', () => {
    const s = strengths([row('a', 20, 30), row('lucky', 1, 5)]);
    // the mean is 35 / 21 = 1.67; lucky: (5 + 8.33) / 6 = 2.22, not 5
    expect(s.get('lucky')).toBe(2.22);
  });

  it('an injury counts half a game', () => {
    const whole = strengths([row('a', 4, 8), row('b', 4, 8)]).get('a');
    const hurt = strengths([row('a', 4, 8, 2), row('b', 4, 8)]).get('a');
    expect(hurt).toBeGreaterThan(whole!);
  });

  it('the rows get the strength of the period and of the career; a missing one is null', () => {
    const rows = withStrength(
      [row('a', 1, 1), row('b', 1, 1)],
      new Map([['a', 1.5]]),
      new Map([
        ['a', 1.7],
        ['b', 0.9],
      ]),
    );
    expect(rows.map(r => [r.id, r.str, r.strC])).toEqual([
      ['a', 1.5, 1.7],
      ['b', null, 0.9],
    ]);
  });

  it('without the column the rows carry no strength', () => {
    const [r] = withStrength([row('a', 1, 1)], null, null);
    expect(r.str).toBeNull();
    expect(r.strC).toBeNull();
  });
});
