import { describe, expect, it } from 'vitest';
import { scoreLine, teamLabels } from './team-label';

const game = {
  teams: [
    { id: 't1', name: 'BMW', color: 'YELLOW' },
    { id: 't2', name: 'HONDA', color: 'RED' },
  ],
  statistics: [
    { playerId: 'a', teamId: 't1', isCaptain: true },
    { playerId: 'b', teamId: 't1', isCaptain: false },
    { playerId: 'c', teamId: 't2', isCaptain: true },
  ],
};
const nicks = new Map([
  ['a', 'Gromov'],
  ['c', 'Romanenko'],
]);

describe('teamLabels (GLOSSARY: Команда, S10.97)', () => {
  it('names a team by its captain', () => {
    const labels = teamLabels(game, id => nicks.get(id));
    expect(labels.get('t1')).toBe('Team Gromov');
    expect(labels.get('t2')).toBe('Team Romanenko');
  });

  it('calls a team by its colour without a captain or while the names load, never BMW or HONDA', () => {
    const noCaptain = {
      ...game,
      statistics: game.statistics.filter(s => s.teamId === 't1'),
    };
    expect(teamLabels(noCaptain, id => nicks.get(id)).get('t2')).toBe('Red');
    expect(teamLabels(game, () => undefined).get('t1')).toBe('Yellow');
    // The colour goes with the team, whatever its place
    const swapped = { ...game, teams: [...game.teams].reverse() };
    expect(teamLabels(swapped, () => undefined).get('t2')).toBe('Red');
  });
});

describe('scoreLine (S10.97)', () => {
  it('puts the team of the first captain first, as the score does', () => {
    const g = {
      ...game,
      metadata: {
        scoreFirstDraft: 3,
        scoreSecondDraft: 1,
        captainFirstDraft: 'c',
      },
    };
    expect(scoreLine(g, id => nicks.get(id))).toBe(
      'Team Romanenko 3 : 1 Team Gromov',
    );
  });

  it('falls back to the colours without nicknames', () => {
    expect(scoreLine(game, () => undefined)).toBe('Yellow 0 : 0 Red');
  });
});

describe('a team of an invited captain (S10.229)', () => {
  it('is named after him by the game itself', () => {
    const game = {
      teams: [{ id: 'Y', name: 'BMW', color: 'YELLOW' }],
      statistics: [{ playerId: 'guest', teamId: 'Y', isCaptain: true }],
      invited: [{ id: 'guest', name: 'Juris Ozols' }],
    };
    expect(teamLabels(game, () => undefined).get('Y')).toBe('Team Juris Ozols');
  });
});
