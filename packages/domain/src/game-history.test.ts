import { describe, expect, it } from 'vitest';

import {
  changesSince,
  closeVersion,
  gameChanges,
  HISTORY_LIMIT,
  HISTORY_PAUSE_MS,
  latestVotes,
  recordVersion,
  versionContent,
  versionSteps,
  type GameVersion,
  type VersionContent,
} from './game-history.js';

const T0 = Date.parse('2027-01-09T12:00:00.000Z');
const at = (ms: number) => new Date(T0 + ms).toISOString();
const MIN = 60_000;

const row = (playerId: string, teamId: string, over: object = {}) => ({
  playerId,
  teamId,
  goalsByFoot: 0,
  goalsByHead: 0,
  goalsByPenalty: 0,
  goalsByOwn: 0,
  assists: 0,
  isMVP: false,
  isDual: false,
  isCaptain: false,
  position: null,
  positionDetail: null,
  ...over,
});
const goal = (n: number, authorId: string, over: object = {}) => ({
  n,
  kind: 'goal' as const,
  teamId: 'y',
  authorId,
  assistIds: [] as string[],
  ...over,
});
const game = (over: object = {}): VersionContent =>
  versionContent({
    number: 3,
    season: 2027,
    playedAt: new Date(T0),
    status: 'draft',
    teams: [
      { id: 'y', color: 'YELLOW' },
      { id: 'r', color: 'RED' },
    ],
    statistics: [row('ann', 'y', { isCaptain: true }), row('bob', 'r')],
    ...over,
  });
const goals = (n: number) =>
  game({ statistics: [row('ann', 'y', { goalsByFoot: n }), row('bob', 'r')] });

const save = (
  history: readonly GameVersion[],
  content: VersionContent,
  by: string,
  ms: number,
  pinned: number[] = [],
) => recordVersion(history, { content, by, at: at(ms) }, pinned);

describe('recordVersion: a version is one sitting of one person (S10.158)', () => {
  it('a hundred autosaves in a row are one version with the last content', () => {
    let history: readonly GameVersion[] = [];
    for (let i = 1; i <= 100; i++) {
      history = save(history, goals(i), 'ann', i * 4000);
    }
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      n: 1,
      by: 'ann',
      startedAt: at(4000),
      at: at(400_000),
      content: goals(100),
    });
  });

  it('a save that changed nothing leaves the history as it is', () => {
    const one = save([], goals(1), 'ann', 0);
    expect(save(one, goals(1), 'bob', MIN)).toBe(one);
  });

  it('another person begins a new version, and so does the first one after him', () => {
    let history = save([], goals(1), 'ann', 0);
    history = save(history, goals(2), 'bob', MIN);
    history = save(history, goals(3), 'ann', 2 * MIN);
    expect(history.map(v => [v.n, v.by])).toEqual([
      [1, 'ann'],
      [2, 'bob'],
      [3, 'ann'],
    ]);
  });

  it('a vote or a revoke closes the version: the same person begins a new one', () => {
    const closed = closeVersion(save([], goals(1), 'ann', 0));
    const history = save(closed, goals(2), 'ann', MIN);
    expect(history.map(v => v.n)).toEqual([1, 2]);
    expect(history[0].content).toEqual(goals(1));
  });

  it('a pause of more than 30 minutes begins a new version; 30 minutes do not', () => {
    const one = save([], goals(1), 'ann', 0);
    expect(save(one, goals(2), 'ann', HISTORY_PAUSE_MS)).toHaveLength(1);
    expect(save(one, goals(2), 'ann', HISTORY_PAUSE_MS + 1)).toHaveLength(2);
  });

  it('a person who takes all of his own changes back leaves no version', () => {
    const one = save([], goals(1), 'ann', 0);
    const two = save(one, goals(2), 'bob', MIN);
    expect(save(two, goals(1), 'bob', 2 * MIN)).toEqual(one);
  });

  it('keeps the last 50, the oldest go first, except the versions of the last votes', () => {
    let history: readonly GameVersion[] = [];
    for (let i = 1; i <= HISTORY_LIMIT + 5; i++) {
      history = save(history, goals(i), i % 2 ? 'ann' : 'bob', i * MIN, [2]);
    }
    expect(history).toHaveLength(HISTORY_LIMIT);
    expect(history.slice(0, 2).map(v => v.n)).toEqual([2, 7]);
    expect(history.at(-1)!.n).toBe(HISTORY_LIMIT + 5);
  });
});

describe('gameChanges: what differs between two versions (S10.158)', () => {
  it('the date, the number and a skipped week', () => {
    const later = game({
      number: 4,
      playedAt: '2027-01-16T12:00:00.000Z',
      status: 'skipped',
    });
    expect(gameChanges(game(), later)).toEqual([
      { field: 'number', before: 3, after: 4 },
      {
        field: 'playedAt',
        before: '2027-01-09T12:00:00.000Z',
        after: '2027-01-16T12:00:00.000Z',
      },
      { field: 'skipped', before: false, after: true },
    ]);
  });

  it('the status of the votes is not a change of the game', () => {
    expect(gameChanges(game(), game({ status: 'review' }))).toEqual([]);
  });

  it('every number and mark of a player', () => {
    const next = game({
      statistics: [
        row('ann', 'y', {
          isCaptain: true,
          goalsByFoot: 3,
          goalsByHead: 1,
          goalsByPenalty: 1,
          goalsByOwn: 1,
          assists: 2,
          isMVP: true,
          mvpPlace: 1,
          position: 'DEF',
          positionDetail: 'DS',
          injuredInHalf: 2,
        }),
        row('bob', 'r', { isCaptain: true }),
      ],
    });
    const of = (field: string, before: unknown, after: unknown) => ({
      field,
      playerId: 'ann',
      teamId: 'y',
      before,
      after,
    });
    expect(gameChanges(game(), next)).toEqual([
      of('goalsByFoot', 0, 3),
      of('goalsByHead', 0, 1),
      of('goalsByPenalty', 0, 1),
      of('goalsByOwn', 0, 1),
      of('assists', 0, 2),
      of('isMVP', false, true),
      of('mvpPlace', null, 1),
      of('injuredInHalf', null, 2),
      of('position', null, 'DEF · DS'),
      {
        field: 'isCaptain',
        playerId: 'bob',
        teamId: 'r',
        before: false,
        after: true,
      },
    ]);
  });

  it('the position of each half, without the starting one derived from them', () => {
    const halves = (second: object | null) =>
      game({
        statistics: [
          row('ann', 'y', {
            position: 'GK',
            halves: [{ position: 'GK', positionDetail: null }, second],
          }),
          row('bob', 'r'),
        ],
      });
    expect(
      gameChanges(
        halves({ position: 'GK', positionDetail: null }),
        halves(null),
      ),
    ).toEqual([
      {
        field: 'half2',
        playerId: 'ann',
        teamId: 'y',
        before: 'GK',
        after: null,
      },
    ]);
  });

  it('who came, who left and who changed the team', () => {
    const next = game({
      statistics: [row('ann', 'r', { isCaptain: true }), row('cat', 'y')],
    });
    expect(gameChanges(game(), next)).toEqual([
      { field: 'team', playerId: 'ann', before: 'y', after: 'r' },
      { field: 'team', playerId: 'cat', before: null, after: 'y' },
      { field: 'team', playerId: 'bob', before: 'r', after: null },
    ]);
  });

  it('a player who came with goals shows them too', () => {
    const next = game({
      statistics: [...game().statistics, row('cat', 'y', { goalsByFoot: 2 })],
    });
    expect(gameChanges(game(), next)).toEqual([
      { field: 'team', playerId: 'cat', before: null, after: 'y' },
      {
        field: 'goalsByFoot',
        playerId: 'cat',
        teamId: 'y',
        before: 0,
        after: 2,
      },
    ]);
  });

  it('a transfer player has a row in each team', () => {
    const next = game({
      statistics: [
        row('ann', 'y', { isCaptain: true }),
        row('bob', 'r', { isDual: true }),
        row('bob', 'y', { isDual: true, goalsByFoot: 1 }),
      ],
    });
    expect(gameChanges(game(), next)).toEqual([
      {
        field: 'isDual',
        playerId: 'bob',
        teamId: 'r',
        before: false,
        after: true,
      },
      { field: 'team', playerId: 'bob', before: null, after: 'y' },
      {
        field: 'isDual',
        playerId: 'bob',
        teamId: 'y',
        before: false,
        after: true,
      },
      {
        field: 'goalsByFoot',
        playerId: 'bob',
        teamId: 'y',
        before: 0,
        after: 1,
      },
    ]);
  });

  it('rows in another order, and a value left out or null, are no change', () => {
    const plain = game({
      statistics: [
        { playerId: 'bob', teamId: 'r', position: null },
        { playerId: 'ann', teamId: 'y', isCaptain: true, mvpPlace: undefined },
      ],
    });
    expect(gameChanges(game(), plain)).toEqual([]);
  });

  it('the colours and the first team of the draft', () => {
    const colours = game({
      teams: [
        { id: 'y', color: 'RED' },
        { id: 'r', color: 'YELLOW' },
      ],
    });
    expect(gameChanges(game(), colours)).toEqual([
      { field: 'colour', teamId: 'y', before: 'YELLOW', after: 'RED' },
      { field: 'colour', teamId: 'r', before: 'RED', after: 'YELLOW' },
    ]);
    const first = game({
      teams: [
        { id: 'r', color: 'RED' },
        { id: 'y', color: 'YELLOW' },
      ],
    });
    expect(gameChanges(game(), first)).toEqual([
      { field: 'firstTeam', before: 'y', after: 'r' },
    ]);
  });

  it('a goal put in the middle is one change, not a change of every goal after it', () => {
    const before = game({ events: [goal(1, 'ann'), goal(2, 'bob')] });
    const after = game({
      events: [goal(1, 'ann'), goal(2, 'cat'), goal(3, 'bob')],
    });
    expect(gameChanges(before, after)).toEqual([
      {
        field: 'goal',
        goal: 2,
        before: null,
        after: { kind: 'goal', teamId: 'y', authorId: 'cat', assistIds: [] },
      },
    ]);
  });

  it('two goals that change places, and the author of an assist', () => {
    const before = game({ events: [goal(1, 'ann'), goal(2, 'bob')] });
    const attack = { kind: 'own', attack: 'foot', attackerId: 'cat' };
    const own = game({ events: [goal(1, 'ann', attack)] });
    const headed = game({
      events: [goal(1, 'ann', { ...attack, attack: 'head' })],
    });
    expect(gameChanges(own, own)).toEqual([]);
    expect(gameChanges(own, headed)).toMatchObject([
      {
        field: 'goal',
        goal: 1,
        before: { attack: 'foot', attackerId: 'cat' },
        after: { attack: 'head', attackerId: 'cat' },
      },
    ]);
    const swapped = game({ events: [goal(1, 'bob'), goal(2, 'ann')] });
    expect(gameChanges(before, swapped).map(c => c.goal)).toEqual([1, 2]);

    const passed = game({
      events: [goal(1, 'ann'), goal(2, 'bob', { assistIds: ['ann'] })],
    });
    expect(gameChanges(before, passed)).toMatchObject([
      { goal: 2, before: { assistIds: [] }, after: { assistIds: ['ann'] } },
    ]);
  });

  it('the half-time', () => {
    expect(gameChanges(game(), game({ halfTimeAfter: 2 }))).toEqual([
      { field: 'halfTimeAfter', before: null, after: 2 },
    ]);
  });

  it('a long text is only said to be changed', () => {
    const a = game({ marks: { description: 'f1', staffNote: 's' } });
    const b = game({ marks: { description: 'f2', staffNote: 's' } });
    expect(gameChanges(a, b)).toEqual([
      { field: 'description', before: null, after: null },
    ]);
  });
});

describe('versionSteps and changesSince: who changed what (S10.158)', () => {
  const history = [
    { n: 1, by: 'ann', content: goals(1) },
    { n: 2, by: 'bob', content: goals(2) },
    { n: 3, by: 'cat', content: goals(3) },
    {
      n: 4,
      by: 'bob',
      content: { ...goals(3), halfTimeAfter: 1 },
    },
  ].map(v => ({ ...v, startedAt: at(0), at: at(0) }));

  it('each version has its changes against the one before; the first has nothing to compare', () => {
    const steps = versionSteps(history);
    expect(steps.map(s => s.version.n)).toEqual([1, 2, 3, 4]);
    expect(steps[0].changes).toBeNull();
    expect(steps[1].changes).toMatchObject([
      { field: 'goalsByFoot', before: 1, after: 2 },
    ]);
  });

  it('since a version: the first value, the last value and who changed it last', () => {
    expect(changesSince(history, 1)).toEqual([
      expect.objectContaining({ field: 'halfTimeAfter', by: 'bob', n: 4 }),
      expect.objectContaining({
        field: 'goalsByFoot',
        before: 1,
        after: 3,
        by: 'cat',
        n: 3,
      }),
    ]);
  });

  it('nothing since the last version; a version that is gone gives null', () => {
    expect(changesSince(history, 4)).toEqual([]);
    expect(changesSince(history, 9)).toBeNull();
  });

  it('a value changed and changed back is not shown', () => {
    const back = [...history.slice(0, 2), { ...history[0], n: 3, by: 'cat' }];
    expect(changesSince(back, 1)).toEqual([]);
  });
});

describe('latestVotes (S10.158)', () => {
  it('a new vote moves the point of the person, the others keep theirs', () => {
    const votes = [
      { accountId: 'ann', n: 1 },
      { accountId: 'bob', n: 1 },
    ];
    expect(latestVotes(votes, 'ann', 3)).toEqual([
      { accountId: 'bob', n: 1 },
      { accountId: 'ann', n: 3 },
    ]);
  });
});
