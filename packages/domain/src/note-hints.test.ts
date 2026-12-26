import { describe, expect, it } from 'vitest';
import { noteHints } from './note-hints.js';

// All the names are made up
const LEAGUE = [
  ['Falcon'],
  ['Lynx'],
  ['Otter'],
  ['Wolf', 'Ivo Wolfson'],
  ['Hawk'],
  ['Сокол', 'Иван Соколов'],
];

const ENGLISH = `14.11.2015. BMW – HONDA 6:4. Rain, 8 players came at 10:30.
BMW: Falcon (c), Lynx, Otter, Mole.
HONDA: Wolf (c), Hawk, Kite, Moth.
Goals BMW: Falcon 3 (one with the head), Lynx 2.
Goals HONDA: Wolf 2, Hawk 1, Kite 1.
Passes: Lynx 2, Falcon 1, Hawk 1.
Own goal: Moth (HONDA).
MVP: Falcon. A great game!`;

const REVIEW = `48 ТУР | BMW — HONDA 4:1 (1-1; 3-0)
31 октября 2026. Сезон 2025/26
Табло
1-0 Сокол (головой), Lynx +2
1-1 Hawk
2-1 Барсук (автогол)
3-1 Lynx, Сокол
4-1 Lynx
Драфт и составы команд
1. Сокол (1+1) MVP
2. Lynx (2+1)
3. Hawk (1+0)
4. Барсук (0+0)`;

describe('noteHints: what the text of a game seems to say (S10.40)', () => {
  it('reads a note written by hand', () => {
    expect(noteHints(ENGLISH, LEAGUE)).toEqual({
      date: '2015-11-14',
      teams: ['BMW', 'HONDA'],
      score: [6, 4],
      players: 8,
      goals: 9,
      assists: 4,
      ownGoals: 1,
      mvp: 'Falcon',
      unknown: ['Mole', 'Kite', 'Moth'],
    });
  });

  it('reads a round review: the squads with (goals+assists), the board', () => {
    expect(noteHints(REVIEW, LEAGUE)).toEqual({
      date: '2026-10-31',
      teams: ['BMW', 'HONDA'],
      score: [4, 1],
      players: 4,
      goals: 4,
      assists: 2,
      ownGoals: 1,
      mvp: 'Сокол',
      unknown: ['Барсук'],
    });
  });

  it('knows a person by any of the names, whatever the case', () => {
    expect(noteHints('BMW: ivo wolfson, FALCON', LEAGUE)).toMatchObject({
      players: 2,
      unknown: [],
    });
  });

  it('counts the known names of a text without squads', () => {
    expect(
      noteHints('Short note: 5:4, Falcon and Wolf scored. Falcon!', LEAGUE),
    ).toMatchObject({ score: [5, 4], players: 2, unknown: [] });
  });

  it('a time and a date are not a score', () => {
    expect(noteHints('07.11.2015, 11:30, sunny', LEAGUE).score).toBeNull();
  });

  it('an impossible date is not a date', () => {
    expect(noteHints('45.13.2015', LEAGUE).date).toBeNull();
  });

  it('says nothing about an empty text', () => {
    expect(noteHints('  ', LEAGUE)).toEqual({
      date: null,
      teams: [],
      score: null,
      players: 0,
      goals: null,
      assists: null,
      ownGoals: 0,
      mvp: null,
      unknown: [],
    });
  });

  it('reads the longest note at once, whatever is in it', () => {
    const started = performance.now();
    for (const piece of ['a ', '(1+', 'Goals: ', 'Aa '.repeat(9) + '\n'])
      noteHints(piece.repeat(20000 / piece.length), LEAGUE);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
