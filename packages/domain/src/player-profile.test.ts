// The player page (GLOSSARY «Стиль игры», «Тяжёлые соперники и лучшие союзники», «Победы по цвету команды», S10.58)
import { EnumPlayerPosition, EnumTeamColor } from '@sfl/schemas';
import {
  METADATA_BY_GAME_DEFAULT,
  METADATA_COMMON_TOTALS_GAME_DEFAULT,
  type GameOutcome,
} from './metadata.js';
import { rangePlayersMetadata } from './player-range-metadata.js';
import {
  colorRecords,
  playerPairs,
  startingRoles,
  styleOfPlay,
  type ProfileGameInput,
} from './player-profile.js';

const OPPOSITE: Record<string, GameOutcome> = { W: 'L', L: 'W', D: 'D' };

const row = (outcome: GameOutcome, first: boolean, over: object = {}) =>
  ({
    ...METADATA_BY_GAME_DEFAULT,
    ...METADATA_COMMON_TOTALS_GAME_DEFAULT,
    asFirstDraft: first,
    asSecondDraft: !first,
    hasWon: outcome === 'W',
    hasDraw: outcome === 'D',
    hasLose: outcome === 'L',
    ancient: { totalPoints: 0, plusMinus: 0, lastResult: 0, outcome },
    positional: null,
    ...over,
  }) as any;

let number = 0;
/** A game by the outcome of the first team; `over` changes the row of a player. */
const game = (
  outcome: GameOutcome,
  first: string[],
  second: string[],
  over: Record<string, object> = {},
  colors: ProfileGameInput['colors'] = [
    EnumTeamColor.Yellow,
    EnumTeamColor.Red,
  ],
): ProfileGameInput => ({
  id: `g${++number}`,
  season: 2027,
  number,
  colors,
  metadata: {
    scoreFirstDraft: 0,
    scoreSecondDraft: 0,
    captainFirstDraft: '',
    captainSecondDraft: '',
    players: Object.fromEntries([
      ...first.map(id => [id, row(outcome, true, over[id])]),
      ...second.map(id => [id, row(OPPOSITE[outcome], false, over[id])]),
    ]),
  },
});
const times = (n: number, make: () => ProfileGameInput) =>
  Array.from({ length: n }, make);
const transfer = { asFirstDraft: true, asSecondDraft: true, asDual: true };

describe('playerPairs', () => {
  it('counts the wins of the player against a rival and with an ally', () => {
    const games = [
      ...times(3, () => game('L', ['anna', 'ally'], ['wolf'])),
      game('D', ['anna', 'ally'], ['wolf']),
      // The sides change places: the outcome is still that of Anna
      game('L', ['wolf'], ['anna', 'ally']),
    ];
    const { opponents, allies } = playerPairs(games, 'anna', 'ancient');
    expect(opponents).toEqual([
      { playerId: 'wolf', games: 5, won: 1, draws: 1, lost: 3 },
    ]);
    expect(allies).toEqual([
      { playerId: 'ally', games: 5, won: 1, draws: 1, lost: 3 },
    ]);
  });

  it('needs five games of the two', () => {
    const games = times(4, () => game('W', ['anna', 'ally'], ['wolf']));
    expect(playerPairs(games, 'anna', 'ancient')).toEqual({
      opponents: [],
      allies: [],
    });
  });

  it('the hardest rival and the best ally are first, three of each', () => {
    const against = (rival: string, won: number) => [
      ...times(won, () => game('W', ['anna', `with-${rival}`], [rival])),
      ...times(5 - won, () => game('L', ['anna', `with-${rival}`], [rival])),
    ];
    const games = [
      ...against('c', 3),
      ...against('a', 1),
      ...against('d', 4),
      ...against('b', 2),
    ];
    const { opponents, allies } = playerPairs(games, 'anna', 'ancient');
    expect(opponents.map(p => p.playerId)).toEqual(['a', 'b', 'c']);
    expect(allies.map(p => p.playerId)).toEqual(['with-d', 'with-c', 'with-b']);
  });

  it('equal rates: the difference of wins and losses, then the games decide', () => {
    const games = [
      ...times(5, () => game('D', ['anna'], ['draws'])),
      ...times(5, () => game('L', ['anna'], ['losses'])),
      ...times(6, () => game('L', ['anna'], ['more'])),
    ];
    expect(
      playerPairs(games, 'anna', 'ancient').opponents.map(p => p.playerId),
    ).toEqual(['more', 'losses', 'draws']);
  });

  it('a game where one of the two changed the team is not counted', () => {
    const games = [
      ...times(4, () => game('W', ['anna'], ['wolf'])),
      game('W', ['anna'], ['wolf'], { wolf: transfer }),
      game('W', ['anna'], ['wolf'], { anna: transfer }),
    ];
    expect(playerPairs(games, 'anna', 'ancient').opponents).toEqual([]);
  });

  it('each system has its own outcome and the positional one its own games', () => {
    const positional = { positional: { outcome: 'L' } };
    const games = [
      ...times(5, () => game('W', ['anna'], ['wolf'], { anna: positional })),
      game('W', ['anna'], ['wolf']),
    ];
    expect(playerPairs(games, 'anna', 'ancient').opponents[0]).toMatchObject({
      games: 6,
      won: 6,
    });
    expect(playerPairs(games, 'anna', 'positional').opponents[0]).toMatchObject(
      { games: 5, won: 0, lost: 5 },
    );
  });
});

describe('colorRecords', () => {
  it('the colour belongs to the team, not to its place; the old white is yellow', () => {
    const games = [
      game('W', ['anna'], ['wolf']),
      game('W', ['wolf'], ['anna'], {}, [
        EnumTeamColor.Red,
        EnumTeamColor.White,
      ]),
      game('D', ['anna'], ['wolf'], {}, [
        EnumTeamColor.Red,
        EnumTeamColor.Yellow,
      ]),
    ];
    expect(colorRecords(games, 'anna', 'ancient')).toEqual({
      yellow: { games: 2, won: 1, draws: 0, lost: 1 },
      red: { games: 1, won: 0, draws: 1, lost: 0 },
    });
  });

  it('leaves out a transfer, a team without a colour and a game he missed', () => {
    const games = [
      game('W', ['anna'], ['wolf'], { anna: transfer }),
      game('W', ['anna'], ['wolf'], {}, [null, null]),
      game('W', ['boris'], ['wolf']),
    ];
    const none = { games: 0, won: 0, draws: 0, lost: 0 };
    expect(colorRecords(games, 'anna', 'ancient')).toEqual({
      yellow: none,
      red: none,
    });
  });
});

describe('startingRoles', () => {
  it('counts the roles he started with, the most often first, only with the positional system', () => {
    const as = (hasPosition: EnumPlayerPosition, positional: object | null) =>
      game('W', ['anna'], ['wolf'], { anna: { hasPosition, positional } });
    const rated = { outcome: 'W' };
    const games = [
      as(EnumPlayerPosition.Defender, rated),
      as(EnumPlayerPosition.Forward, rated),
      as(EnumPlayerPosition.Forward, rated),
      as(EnumPlayerPosition.Goalkeeper, null),
    ];
    expect(startingRoles(games, 'anna')).toEqual([
      { role: 'FWD', games: 2 },
      { role: 'DEF', games: 1 },
    ]);
  });
});

describe('styleOfPlay', () => {
  const style = (games: ProfileGameInput[], id: string) =>
    Object.fromEntries(
      styleOfPlay(rangePlayersMetadata(games), games.length, id, 'ancient').map(
        a => [a.axis, [a.value, a.average]],
      ),
    );
  const scored = (head: number, foot = 0) => ({
    totalGoalsByHead: head,
    totalGoalsByFoot: foot,
    totalGoals: head * 2 + foot,
  });

  it('every axis is a share of the best of the league, next to the average', () => {
    const games = [
      game('W', ['anna'], ['wolf'], {
        anna: { ...scored(1, 1), isMvp: true, totalAssists: 1 },
        wolf: { totalAssists: 3 },
      }),
      game('W', ['anna'], ['wolf'], { wolf: scored(0, 1) }),
    ];
    // A goal by head is one goal here: 2 goals of Anna against 1 of Wolf
    expect(style(games, 'anna')).toEqual({
      goals: [1, 0.75],
      assists: [1 / 3, 2 / 3],
      headers: [1, 0.5],
      wins: [1, 0.5],
      mvp: [1, 0.5],
      presence: [1, 1],
    });
    expect(style(games, 'wolf').goals).toEqual([0.5, 0.75]);
  });

  it('a guest of one game is not the best of the league, his own axis stops at the edge', () => {
    const games = [
      ...times(9, () => game('W', ['anna'], ['wolf'], { anna: scored(0, 1) })),
      game('W', ['guest'], ['wolf'], { guest: scored(0, 7) }),
    ];
    expect(style(games, 'anna').goals).toEqual([1, 0.5]);
    expect(style(games, 'guest').goals).toEqual([1, 0.5]);
    expect(style(games, 'guest').presence[0]).toBeCloseTo(0.1);
  });

  it('nobody has it: zero, not a division by zero', () => {
    const games = [game('D', ['anna'], ['wolf'])];
    expect(style(games, 'anna').mvp).toEqual([0, 0]);
  });

  it('a player without games has no style', () => {
    const games = [game('D', ['anna'], ['wolf'])];
    expect(
      styleOfPlay(rangePlayersMetadata(games), 1, 'nobody', 'ancient'),
    ).toEqual([]);
  });
});
