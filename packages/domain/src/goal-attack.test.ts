// Own goals and penalties by how the attack ended (GLOSSARY: Гол, Автогол, Передача; the owner
// 2026-12-29, S10.222): after a header they weigh 2, and the people of the attack get their points.
import { describe, expect, it } from 'vitest';

import { teamGamePoints } from './forecast.js';
import { scoreTimeline } from './game-course.js';
import {
  calculateGameMetadata,
  calculatePlayerGameResultMetadata,
  halfScores,
  playerPointsBreakdown,
  rowGamePoints,
  type GameEvent,
  type GameInput,
} from './game-metadata.js';
import { goalMoments } from './goal-moments.js';
import { goalWeight } from './goal-weight.js';
import { scoreMismatches } from './score-check.js';

const stat = (playerId: string, teamId: string, over = {}) => ({
  playerId,
  teamId,
  isCaptain: ['a', 'x'].includes(playerId),
  position: null,
  ...over,
});

/** One goal for T1: `a` takes the penalty or `x` puts it into his own net; b was last on it, c passed. */
const gameOf = (
  kind: 'penalty' | 'own',
  attack?: 'foot' | 'head',
  over: Partial<GameEvent> = {},
): GameInput => {
  const event: GameEvent = {
    kind,
    teamId: 'T1',
    authorId: kind === 'own' ? 'x' : 'a',
    assistIds: ['c'],
    ...(attack ? { attack, attackerId: 'b' } : {}),
    ...over,
  };
  const assists = (id: string) => ({
    assists:
      kind === 'own' && !attack
        ? 0
        : +(event.assistIds.includes(id) || event.attackerId === id),
  });
  return {
    season: 2027,
    halfTimeAfter: 1,
    teams: [{ id: 'T1' }, { id: 'T2' }],
    statistics: [
      stat('a', 'T1', { goalsByPenalty: +(kind === 'penalty') }),
      stat('b', 'T1', assists('b')),
      stat('c', 'T1', assists('c')),
      stat('x', 'T2', { goalsByOwn: +(kind === 'own') }),
    ],
    events: [event],
  };
};

const points = (game: GameInput, id: string) => {
  const { ancient, positional } = playerPointsBreakdown(game, id);
  const goals = positional.lines.find(l => l.kind === 'goals')!;
  return { ancient: ancient.totalPoints, positional: goals.points };
};
const both = (n: number) => ({ ancient: n, positional: n });

describe('the table of the rules (S10.222)', () => {
  it.each([
    ['penalty', 'foot', 1, both(1), both(1)],
    ['penalty', 'head', 2, both(2), both(2)],
    ['own', 'foot', 1, { ancient: 0, positional: -1 }, both(1)],
    ['own', 'head', 2, { ancient: 0, positional: -2 }, both(2)],
  ] as const)(
    '%s after %s: %i in the score',
    (kind, attack, score, author, helper) => {
      const game = gameOf(kind, attack);

      expect(calculateGameMetadata(game).score).toEqual([score, 0]);
      expect(points(game, kind === 'own' ? 'x' : 'a')).toEqual(author);
      expect(points(game, 'b')).toEqual(helper);
      expect(points(game, 'c')).toEqual(helper);
    },
  );

  it('a goal saved without the attack counts as before', () => {
    const own = gameOf('own');
    expect(calculateGameMetadata(own).score).toEqual([1, 0]);
    expect(points(own, 'x').positional).toBe(-1);
    expect(points(own, 'c')).toEqual(both(0));

    const penalty = gameOf('penalty');
    expect(calculateGameMetadata(penalty).score).toEqual([1, 0]);
    expect(points(penalty, 'c')).toEqual(both(1));
  });

  it('the fouled player who takes the penalty himself scores only', () => {
    const game = gameOf('penalty', 'head', { attackerId: 'a' });
    game.statistics[0].assists = 0;

    expect(points(game, 'a')).toEqual(both(2));
    expect(points(game, 'c')).toEqual(both(2));
  });
});

describe('one weight everywhere', () => {
  const teams = ['T1', 'T2'] as const;

  it('the weight does not listen to an attack of a plain goal', () => {
    const event = { teamId: 'T1', authorId: 'a', assistIds: [] };
    expect(goalWeight({ ...event, kind: 'goal' })).toBe(1);
    expect(goalWeight({ ...event, kind: 'head' })).toBe(2);
    expect(goalWeight({ ...event, kind: 'goal', attack: 'head' })).toBe(1);
  });

  it.each(['penalty', 'own'] as const)(
    '%s after a header: the course, the halves, the check of the score, the team',
    kind => {
      const game = gameOf(kind, 'head');
      const events = game.events!;

      expect(scoreTimeline(events, teams, null)[0]).toMatchObject({
        a: 2,
        weight: 2,
      });
      expect(halfScores(game)![0].get('T1')).toBe(2);
      expect(scoreMismatches({ ...game, finalScore: [2, 0] } as never)).toEqual(
        [],
      );
      expect(playerPointsBreakdown(game, 'c').ancient.plusMinus).toBe(2);
      expect(teamGamePoints(game, 'ancient')).toEqual([
        kind === 'own' ? 4 : 6,
        0,
      ]);
    },
  );

  it('the winning goal is found with the weight', () => {
    const goal = { teamId: 'T2', authorId: 'x', assistIds: [] };
    const events: GameEvent[] = [
      { ...goal, kind: 'goal' },
      { ...gameOf('penalty', 'head').events![0] },
    ];
    expect(goalMoments(events, teams)).toEqual({ first: 0, winning: 1 });
  });

  it('the points of the rows, of the players and of the game agree', () => {
    for (const kind of ['penalty', 'own'] as const) {
      const game = gameOf(kind, 'head');
      const metadata = calculateGameMetadata(game);
      const rows = game.statistics.map(r => rowGamePoints(r, game, true));
      const sum = rows.reduce((a, b) => a + b, 0);
      expect(metadata.totalPoints).toBe(sum);
      for (const [i, row] of game.statistics.entries()) {
        const id = String(row.playerId);
        const player = calculatePlayerGameResultMetadata(id, {
          ...game,
          metadata,
        });
        expect(player.errors).toEqual([]);
        expect(player.totalPoints).toBe(rows[i]);
      }
    }
  });

  it('a penalty after a header weighs 2 among the goals of its scorer', () => {
    const game = gameOf('penalty', 'head');
    game.statistics[1].goalsByFoot = 1;
    game.events!.push({
      kind: 'goal',
      teamId: 'T1',
      authorId: 'b',
      assistIds: [],
    });
    const metadata = calculateGameMetadata(game);

    expect(metadata.mvpByGoalsIds).toEqual(['a']);
    expect(
      calculatePlayerGameResultMetadata('a', { ...game, metadata }).totalGoals,
    ).toBe(2);
  });
});
