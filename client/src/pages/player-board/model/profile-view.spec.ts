import { describe, expect, it } from 'vitest';
import { colorRows, pairRows, positionRows, radarAxes } from './profile-view';

const record = { games: 8, won: 5, draws: 1, lost: 2 };

describe('the profile of a player on the page (S10.58)', () => {
  it('the axes of the radar have the words of the page', () => {
    expect(
      radarAxes([
        { axis: 'goals', value: 1, average: 0.5 },
        { axis: 'mvp', value: 0.2, average: 0.1 },
      ]),
    ).toEqual([
      { t: 'Goals', a: 1, b: 0.5 },
      { t: 'MVP', a: 0.2, b: 0.1 },
    ]);
  });

  it('a pair has the name of the person, the record and the win rate', () => {
    const people = [{ id: 'wolf', nickname: 'Wolf' }];
    expect(
      pairRows(
        [
          { playerId: 'wolf', ...record },
          { playerId: 'gone', ...record },
        ],
        people,
      ),
    ).toEqual([{ player: people[0], rec: '5–1–2', pct: 63 }]);
  });

  it('a colour without games is left out', () => {
    const none = { games: 0, won: 0, draws: 0, lost: 0 };
    expect(colorRows({ yellow: record, red: none })).toEqual([
      {
        name: 'Yellow',
        color: 'var(--sfl-team-yellow)',
        rec: '5–1–2',
        pct: 63,
      },
    ]);
  });

  it('the share of each starting position', () => {
    expect(
      positionRows([
        { role: 'FWD', games: 2 },
        { role: 'DEF', games: 1 },
      ]),
    ).toEqual([
      { role: 'FWD', name: 'Forward', games: 2, pct: 67 },
      { role: 'DEF', name: 'Defender', games: 1, pct: 33 },
    ]);
    expect(positionRows([])).toEqual([]);
  });
});
