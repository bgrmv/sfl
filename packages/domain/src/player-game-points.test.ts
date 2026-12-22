// Points of a player for one game (GLOSSARY: Очки игрока): goals with their weight,
// assists (before a head goal ×2), minus own goals; the positional system adds the
// bonus of the position for the result (GLOSSARY: Новая система счёта).
import { describe, expect, it } from 'vitest';

import {
  ancientGamePoints,
  calculateGameMetadata,
  headAssistsOf,
  playerGamePoints,
  playerPointsBreakdown,
  positionBonus,
  type GameEvent,
  type GameInput,
} from './game-metadata.js';
import { EnumPlayerPosition } from './metadata.js';

const events: GameEvent[] = [
  { kind: 'head', teamId: 'T1', authorId: 'a', assistIds: ['b'] },
  { kind: 'goal', teamId: 'T1', authorId: 'a', assistIds: ['c'] },
  { kind: 'goal', teamId: 'T2', authorId: 'x', assistIds: ['d'] },
  { kind: 'own', teamId: 'T2', authorId: 'c', assistIds: [] },
  { kind: 'head', teamId: 'T2', authorId: 'x', assistIds: ['d'] },
];

describe('Player in a Game: head assists', () => {
  it('counts the assists before a goal by head', () => {
    expect(headAssistsOf('b', events)).toBe(1);
    expect(headAssistsOf('c', events)).toBe(0);
    expect(headAssistsOf('d', events)).toBe(1);
  });

  it('a dual player counts them by the team of the row', () => {
    expect(headAssistsOf('d', events, 'T2')).toBe(1);
    expect(headAssistsOf('d', events, 'T1')).toBe(0);
  });

  it('without the order of the goals there are none', () => {
    expect(headAssistsOf('b', undefined)).toBe(0);
  });
});

describe('Player in a Game: points', () => {
  it('a head goal is 2, an assist before it is 2, an own goal is −1', () => {
    expect(playerGamePoints({ goalsByHead: 1, goalsByFoot: 1 }, 0)).toBe(3);
    expect(playerGamePoints({ assists: 1 }, 1)).toBe(2);
    expect(playerGamePoints({ assists: 1, goalsByOwn: 1 }, 0)).toBe(0);
    expect(playerGamePoints({ goalsByPenalty: 1 }, 0)).toBe(1);
    expect(playerGamePoints({}, 0)).toBe(0);
  });

  it('the points of the players add up to the points of the game', () => {
    const game: GameInput = {
      teams: [{ id: 'T1' }, { id: 'T2' }],
      statistics: [
        {
          playerId: 'a',
          teamId: 'T1',
          goalsByHead: 1,
          goalsByFoot: 1,
          isCaptain: true,
        },
        { playerId: 'b', teamId: 'T1', assists: 1 },
        { playerId: 'c', teamId: 'T1', assists: 1, goalsByOwn: 1 },
        {
          playerId: 'x',
          teamId: 'T2',
          goalsByFoot: 1,
          goalsByHead: 1,
          isCaptain: true,
        },
        { playerId: 'd', teamId: 'T2', assists: 2 },
      ],
      events,
    };
    const sum = game.statistics.reduce(
      (acc, s) =>
        acc +
        playerGamePoints(
          s,
          headAssistsOf(String(s.playerId), events, String(s.teamId)),
        ),
      0,
    );
    expect(sum).toBe(calculateGameMetadata(game).totalPoints);
  });
});

describe('Player in a Game: ANCIENT knows no own goals (owner 2026-12-22)', () => {
  it('an own goal takes nothing in the old system, −1 in the new one', () => {
    expect(ancientGamePoints({ assists: 1, goalsByOwn: 1 }, 0)).toBe(1);
    expect(ancientGamePoints({ goalsByHead: 1, goalsByOwn: 2 }, 1)).toBe(3);
    expect(playerGamePoints({ assists: 1, goalsByOwn: 1 }, 0)).toBe(0);
  });

  it('the breakdown of a game: ANCIENT without the own goal, POSITIONAL with it', () => {
    const game: GameInput = {
      season: 2027,
      teams: [{ id: 'T1' }, { id: 'T2' }],
      statistics: [
        { playerId: 'c', teamId: 'T1', assists: 1, goalsByOwn: 1 },
        { playerId: 'x', teamId: 'T2', goalsByFoot: 1 },
      ],
    };
    const b = playerPointsBreakdown(game, 'c');
    expect(b.ancient.totalPoints).toBe(1);
    expect(b.ancient.lines[0]).toMatchObject({ kind: 'goals', goalsByOwn: 0 });
    expect(b.positional.lines[0]).toMatchObject({
      kind: 'goals',
      goalsByOwn: 1,
      points: 0,
    });
  });
});

describe('Player in a Game: bonus of the position', () => {
  it('a win gives GK 4, DEF 3, MID 2, FWD 1; a loss takes as much', () => {
    expect(positionBonus(EnumPlayerPosition.Goalkeeper, 'won')).toBe(4);
    expect(positionBonus(EnumPlayerPosition.Defender, 'won')).toBe(3);
    expect(positionBonus(EnumPlayerPosition.Midfielder, 'lost')).toBe(-2);
    expect(positionBonus(EnumPlayerPosition.Forward, 'lost')).toBe(-1);
  });

  // M-02 fixed (S10.107): +0.5 for a draw to whoever played, whatever the role
  it('+0.5 in a draw; nothing without a position or without a result (dual)', () => {
    expect(positionBonus(EnumPlayerPosition.Goalkeeper, 'draw')).toBe(0.5);
    expect(positionBonus(null, 'draw')).toBe(0.5);
    expect(positionBonus(null, 'won')).toBe(0);
    expect(positionBonus(EnumPlayerPosition.Defender, null)).toBe(0);
  });
});
