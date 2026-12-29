// The order of the goals must match the totals of the players (S10.27).
import { describe, expect, it } from 'vitest';

import {
  gameEventViolations,
  gameInputSchema,
  type GameEventsToCheck,
} from './schemas.js';

const stat = (playerId: string, teamId: string, over = {}) => ({
  playerId,
  teamId,
  isCaptain: false,
  goalsByFoot: 0,
  goalsByHead: 0,
  goalsByPenalty: 0,
  goalsByOwn: 0,
  assists: 0,
  ...over,
});

// T1: a scores with the head (assist of b) and with the leg (assist of c); T2: x scores a penalty
const game = (over: Partial<GameEventsToCheck> = {}): GameEventsToCheck => ({
  teams: [{ id: 'T1' }, { id: 'T2' }],
  statistics: [
    stat('a', 'T1', { goalsByHead: 1, goalsByFoot: 1, isCaptain: true }),
    stat('b', 'T1', { assists: 1 }),
    stat('c', 'T1', { assists: 1 }),
    stat('x', 'T2', { goalsByPenalty: 1, isCaptain: true }),
  ],
  events: [
    { n: 1, kind: 'head', teamId: 'T1', authorId: 'a', assistIds: ['b'] },
    { n: 2, kind: 'penalty', teamId: 'T2', authorId: 'x', assistIds: [] },
    { n: 3, kind: 'goal', teamId: 'T1', authorId: 'a', assistIds: ['c'] },
  ],
  ...over,
});

const paths = (g: GameEventsToCheck) => gameEventViolations(g).map(v => v.path);

describe('gameEventViolations', () => {
  it('a game without events has none, and so has a full match', () => {
    expect(gameEventViolations(game({ events: undefined }))).toEqual([]);
    expect(gameEventViolations(game())).toEqual([]);
  });

  it('an empty list does not match a game with goals', () => {
    expect(paths(game({ events: [] }))).toContain('events');
  });

  it('an extra goal is named by its place', () => {
    const g = game();
    g.events!.push({
      n: 4,
      kind: 'goal',
      teamId: 'T1',
      authorId: 'a',
      assistIds: [],
    });

    expect(paths(g)).toContain('events.3.authorId');
  });

  it('a goal that is missing is named by the player and the kind', () => {
    const g = game();
    g.events!.pop();

    expect(paths(g)).toEqual(
      expect.arrayContaining(['events', 'statistics.a.goalsByFoot']),
    );
  });

  it('an assist to the scorer himself is a violation', () => {
    const g = game();
    g.events![0].assistIds = ['a'];

    expect(paths(g)).toContain('events.0.assistIds.0');
  });

  it('an assist from a player of the other team is a violation', () => {
    const g = game();
    g.events![0].assistIds = ['x'];

    expect(paths(g)).toContain('events.0.assistIds.0');
  });

  it('four assisters instead of three, and the same player twice in one goal', () => {
    const g = game();
    g.statistics[1] = stat('b', 'T1', { assists: 2 });
    g.events![0].assistIds = ['b', 'b'];
    expect(paths(g)).toContain('events.0.assistIds.1');

    const many = game();
    many.events![0].assistIds = ['b', 'c', 'q', 'r'];
    expect(paths(many)).toContain('events.0.assistIds');
  });

  it('the assists of the players must be the assists of the events', () => {
    const g = game();
    g.statistics[1] = stat('b', 'T1', { assists: 2 });

    expect(paths(g)).toContain('statistics.b.assists');
  });

  it('the goals are numbered 1, 2, 3 in the order given', () => {
    const g = game();
    g.events![1].n = 7;

    expect(paths(g)).toContain('events.1.n');
  });

  it('a goal is credited to a team of the game, scored by a player of that team', () => {
    const g = game();
    g.events![0].teamId = 'T9';
    expect(paths(g)).toContain('events.0.teamId');

    const wrong = game();
    wrong.events![2] = {
      n: 3,
      kind: 'goal',
      teamId: 'T2',
      authorId: 'a',
      assistIds: [],
    };
    expect(paths(wrong)).toContain('events.2.authorId');
  });

  it('an own goal is credited to the other team and its participants are up to four', () => {
    const g: GameEventsToCheck = {
      teams: [{ id: 'T1' }, { id: 'T2' }],
      statistics: [
        stat('a', 'T1', { goalsByOwn: 1, isCaptain: true }),
        stat('b', 'T2', { isCaptain: true }),
        stat('c', 'T2', {}),
      ],
      events: [
        {
          n: 1,
          kind: 'own',
          teamId: 'T2',
          authorId: 'a',
          assistIds: ['b', 'c'],
        },
      ],
    };
    expect(gameEventViolations(g)).toEqual([]);

    g.events![0].teamId = 'T1';
    expect(paths(g)).toContain('events.0.authorId');
  });

  // x puts it into his own net after a header of b, c passed (S10.222)
  const ownAfter = (
    over = {},
    assists = { b: 1, c: 1 },
  ): GameEventsToCheck => ({
    teams: [{ id: 'T1' }, { id: 'T2' }],
    statistics: [
      stat('a', 'T1', { isCaptain: true }),
      stat('b', 'T1', { assists: assists.b }),
      stat('c', 'T1', { assists: assists.c }),
      stat('x', 'T2', { goalsByOwn: 1, isCaptain: true }),
    ],
    events: [
      {
        n: 1,
        kind: 'own',
        teamId: 'T1',
        authorId: 'x',
        assistIds: ['c'],
        attack: 'head',
        attackerId: 'b',
        ...over,
      },
    ],
  });

  it('with a known attack the people of an own goal have assists', () => {
    expect(gameEventViolations(ownAfter())).toEqual([]);
    expect(paths(ownAfter({}, { b: 0, c: 0 }))).toEqual([
      'statistics.b.assists',
      'statistics.c.assists',
    ]);
    expect(
      paths(
        ownAfter({ attack: undefined, attackerId: undefined }, { b: 0, c: 0 }),
      ),
    ).toEqual([]);
  });

  it('the last touch of an own goal is an attacker, named once', () => {
    expect(paths(ownAfter({ attackerId: 'x' }))).toContain(
      'events.0.attackerId',
    );
    expect(paths(ownAfter({ attackerId: 'c' }))).toContain(
      'events.0.attackerId',
    );
    expect(paths(ownAfter({ attack: undefined }))).toContain(
      'events.0.attackerId',
    );
  });

  it('a goal by foot or by head has no attack of its own', () => {
    const g = game();
    g.events![0].attack = 'head';
    expect(paths(g)).toEqual(['events.0.attack']);
  });

  it('the fouled player gets an assist unless he takes the penalty himself', () => {
    const g = game();
    g.events![1] = { ...g.events![1], attack: 'foot', attackerId: 'x' };
    expect(gameEventViolations(g)).toEqual([]);

    g.statistics.push(stat('y', 'T2', { assists: 1 }));
    g.events![1].attackerId = 'y';
    expect(gameEventViolations(g)).toEqual([]);
  });

  it('an assist before a penalty is allowed', () => {
    const g = game();
    g.statistics[3] = stat('x', 'T2', { goalsByPenalty: 1, isCaptain: true });
    g.statistics.push(stat('y', 'T2', { assists: 1 }));
    g.events![1].assistIds = ['y'];

    expect(gameEventViolations(g)).toEqual([]);
  });

  it('a player of both teams (dual) scores for the team of the goal', () => {
    const g: GameEventsToCheck = {
      teams: [{ id: 'T1' }, { id: 'T2' }],
      statistics: [
        stat('a', 'T1', { goalsByFoot: 1, isCaptain: true }),
        stat('a', 'T2', { goalsByFoot: 1 }),
        stat('x', 'T2', { isCaptain: true }),
      ],
      events: [
        { n: 1, kind: 'goal', teamId: 'T1', authorId: 'a', assistIds: [] },
        { n: 2, kind: 'goal', teamId: 'T2', authorId: 'a', assistIds: [] },
      ],
    };

    expect(gameEventViolations(g)).toEqual([]);
  });
});

describe('gameInputSchema with events', () => {
  const body = {
    number: 1,
    season: 2024,
    playedAt: '2024-09-01T10:00:00.000Z',
    status: 'draft',
    teams: [
      { id: 'T1', name: 'White', color: 'WHITE', description: '', logo: '' },
      { id: 'T2', name: 'Red', color: 'RED', description: '', logo: '' },
    ],
    kornatovskyLink: '',
    kornatovskyNote: '',
    description: '',
    statistics: [
      stat('a', 'T1', {
        goalsByFoot: 1,
        isCaptain: true,
        position: 'GK',
        isMVP: false,
        isDual: false,
      }),
      stat('x', 'T2', {
        isCaptain: true,
        position: 'DEF',
        isMVP: false,
        isDual: false,
      }),
    ],
  };

  it('a game with events that match is accepted, one that does not is refused with the path', () => {
    const ok = gameInputSchema.safeParse({
      ...body,
      events: [
        { n: 1, kind: 'goal', teamId: 'T1', authorId: 'a', assistIds: [] },
      ],
    });
    expect(ok.success).toBe(true);

    const bad = gameInputSchema.safeParse({ ...body, events: [] });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues.map(i => i.path.join('.'))).toContain('events');
  });

  it('a game without events is as before', () => {
    expect(gameInputSchema.safeParse(body).success).toBe(true);
  });
});
