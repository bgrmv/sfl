import { noteHints } from '@sfl/domain';
import { describe, expect, it } from 'vitest';
import { noteFound } from './note-found';

const none = noteHints('', []);

describe('noteFound (S10.40)', () => {
  it('an empty text finds nothing', () => {
    expect(noteFound(none, '2015-12-19')).toEqual([]);
  });

  it('names what was found and marks what needs a look', () => {
    const found = noteFound(
      {
        ...none,
        date: '2015-12-12',
        teams: ['Reds', 'Blues'],
        score: [5, 4],
        players: 10,
        goals: 9,
        assists: 1,
        ownGoals: 1,
        mvp: 'Player A',
        unknown: ['Player Z'],
      },
      '2015-12-19',
    );
    expect(found.map(f => f.text)).toEqual([
      'Another date: 12 December 2015',
      '2 teams: Reds, Blues',
      'Score 5:4',
      '10 players',
      '9 goals',
      '1 assist',
      '1 own goal',
      'MVP: Player A',
      '1 name not in the list: Player Z',
    ]);
    expect(found.filter(f => f.warn).map(f => f.text)).toEqual([
      'Another date: 12 December 2015',
      '1 name not in the list: Player Z',
    ]);
  });

  it('the date of the page itself is not repeated', () => {
    expect(noteFound({ ...none, date: '2015-12-19' }, '2015-12-19')).toEqual(
      [],
    );
  });
});
