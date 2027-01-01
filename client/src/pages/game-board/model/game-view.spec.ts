import { loadTexts } from '@shared/i18n/texts';
import { showLanguage } from '@shared/i18n/language';
import { afterEach, describe, expect, it } from 'vitest';
import { scoreTimeline } from '@sfl/domain';
import {
  contribution,
  duelView,
  gameFacts,
  gameView,
  goalKinds,
} from './game-view';

const stat = (playerId: string, teamId: string, over = {}) => ({
  playerId,
  teamId,
  goalsByFoot: 0,
  goalsByHead: 0,
  goalsByPenalty: 0,
  goalsByOwn: 0,
  assists: 0,
  isCaptain: false,
  isMVP: false,
  isDual: false,
  position: 'MID',
  ...over,
});
const half = (position: string) => ({ position, positionDetail: null });
const goal = (n: number, teamId: string, authorId: string, kind = 'goal') => ({
  n,
  kind,
  teamId,
  authorId,
  assistIds: [],
});

/** S26/27: Yellow (a) 2:1 Red (x); t transfers from Yellow to Red at half-time; i is injured. */
const game = (over: Record<string, unknown> = {}) =>
  ({
    id: 'g1',
    number: 7,
    season: 2027,
    status: 'published',
    playedAt: new Date(2026, 10, 14),
    description: 'A windy day',
    storyAuthor: 'Ivo',
    teams: [
      { id: 'Y', name: 'BMW', color: 'YELLOW' },
      { id: 'R', name: 'HONDA', color: 'RED' },
    ],
    statistics: [
      stat('a', 'Y', {
        isCaptain: true,
        goalsByFoot: 1,
        halves: [half('MID'), half('MID')],
      }),
      stat('t', 'Y', {
        isDual: true,
        goalsByFoot: 1,
        halves: [half('DEF'), null],
      }),
      stat('i', 'Y', { injuredInHalf: 2, halves: [half('FWD'), null] }),
      stat('x', 'R', {
        isCaptain: true,
        mvpPlace: 1,
        isMVP: true,
        halves: [half('GK'), half('DEF')],
      }),
      stat('t', 'R', {
        isDual: true,
        goalsByFoot: 1,
        halves: [null, half('MID')],
      }),
    ],
    events: [goal(1, 'Y', 't'), goal(2, 'Y', 'a'), goal(3, 'R', 't')],
    halfTimeAfter: 2,
    metadata: {
      scoreFirstDraft: 2,
      scoreSecondDraft: 1,
      captainFirstDraft: 'a',
      captainSecondDraft: 'x',
      mvpListIds: ['x'],
    },
    ...over,
  }) as never;

const names = new Map([
  ['a', 'Anna'],
  ['t', 'Tom'],
  ['i', 'Ivo'],
  ['x', 'Xan'],
]);

describe('gameView: the game page (S10.102, S10.104)', () => {
  it('the score names the teams by their captains, in the colours of the teams', () => {
    const v = gameView(game(), names);
    expect([v.a.name, v.a.score, v.a.captain]).toEqual([
      'Team Anna',
      2,
      'Anna',
    ]);
    expect([v.b.name, v.b.score, v.b.captain]).toEqual(['Team Xan', 1, 'Xan']);
    expect(v.a.color).toBe('var(--sfl-team-yellow)');
    expect(v.b.color).toBe('var(--sfl-team-red)');
    expect(v.story).toBe('A windy day');
    expect(v.storyAuthor).toBe('Ivo');
  });

  it('the goals go in order with the score after each, split by the half-time', () => {
    const v = gameView(game(), names);
    expect(v.timeline.map(g => [g.score, g.half])).toEqual([
      ['1 : 0', 1],
      ['2 : 0', 1],
      ['2 : 1', 2],
    ]);
    expect(v.halves!.map(h => [h.title, h.a, h.b])).toEqual([
      ['1st half', 2, 0],
      ['2nd half', 0, 1],
    ]);
  });

  it('without the half-time the goals are one list and no half has a score', () => {
    const v = gameView(game({ halfTimeAfter: null }), names);
    expect(v.halves).toBeNull();
    expect(v.timeline.every(g => g.half === null)).toBe(true);
  });

  it('the squads show goals and assists, the medal, the transfer, the injury and a change of position', () => {
    const v = gameView(game(), names);
    const [yellow, red] = v.squads;
    expect(yellow.color).toBe('var(--sfl-team-yellow)');
    const by = (s: typeof yellow, id: string) =>
      s.players.find(p => p.id === id)!;
    expect(by(yellow, 't').transfer).toBe('Transfer · 1st half here');
    expect(by(red, 't').transfer).toBe('Transfer · 2nd half here');
    expect(by(yellow, 'i').injured).toBe(
      'Injured at half-time or in the 2nd half',
    );
    expect(by(yellow, 'a').transfer).toBe('');
    expect(by(red, 'x')).toMatchObject({
      medal: 'Gold MVP',
      medalPlace: 1,
      halves: 'GK → DEF',
      captain: true,
    });
    expect(by(yellow, 'a').halves).toBe('');
    expect(v.mvp).toEqual([
      {
        id: 'x',
        number: null,
        color: 'var(--sfl-team-red)',
        did: '',
        name: 'Xan',
        place: 1,
        medal: 'Gold MVP',
        reason: '',
        page: 'x',
        invited: false,
        deceased: false,
      },
    ]);
  });

  it('a game before S26/27 shows no positions, the transfer still says his half (S10.127)', () => {
    const v = gameView(
      game({
        season: 2026,
        statistics: [
          stat('a', 'Y', { isCaptain: true }),
          stat('t', 'Y', { halves: [{ position: null }, null] }),
          stat('t', 'R', { halves: [null, { position: null }] }),
          stat('x', 'R', { isCaptain: true }),
        ],
      }) as never,
      new Map(),
    );
    expect(v.positions).toBe(false);
    const players = v.squads.flatMap(s => s.players);
    expect(players.every(p => !p.pos && !p.halves)).toBe(true);
    expect(players.filter(p => p.transfer).map(p => p.transfer)).toEqual([
      'Transfer · 1st half here',
      'Transfer · 2nd half here',
    ]);
    expect(gameView(game() as never, new Map()).positions).toBe(true);
  });

  it('the squads go in the order of the draft; the drafts pick in turns (S10.139)', () => {
    const v = gameView(
      game({
        statistics: [
          stat('b', 'Y'),
          stat('x', 'R', { isCaptain: true }),
          stat('a', 'Y', { isCaptain: true }),
          stat('c', 'Y'),
          stat('y', 'R'),
        ],
      }),
      new Map(),
    );
    const [yellow, red] = v.squads;
    expect(yellow.players.map(p => [p.id, p.pick])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 3],
    ]);
    expect(red.players.map(p => [p.id, p.pick])).toEqual([
      ['x', 0],
      ['y', 2],
    ]);
  });
});

describe('contribution (S10.182)', () => {
  it.each([
    [2, 1, '2 goals, 1 assist'],
    [1, 0, '1 goal'],
    [0, 3, '3 assists'],
    [0, 0, ''],
  ])('%i and %i: "%s"', (goals, assists, text) => {
    expect(contribution(goals, assists).replace(/\s/g, ' ')).toBe(text);
  });
});

describe('gameFacts: what stands out (S10.182)', () => {
  const facts = (order: string, final: [number, number]) =>
    gameFacts(
      scoreTimeline(
        [...order].map((t, i) => goal(i + 1, t, 'p') as never),
        ['Y', 'R'],
        null,
      ),
      final,
      final[0] + final[1],
      ['Team A', 'Team X'],
    ).map(f => (f.team ? `${f.team}: ${f.text}` : f.text).replace(/\s/g, ' '));

  it('a comeback first, then the lead, the run and the number of goals', () => {
    expect(facts('YRRYYY', [4, 2])).toEqual([
      'Comeback from 1:2',
      'The lead changed 2 times',
      'Team A: 3 goals in a row',
      '6 goals',
    ]);
  });

  it('the comeback has the winner first, also for the second team', () => {
    expect(facts('YYRRRYR', [3, 4])[0]).toBe('Comeback from 0:2');
  });

  it('a clean sheet; one goal is not "1 goals"; 0 : 0 has nothing to tell', () => {
    expect(facts('Y', [1, 0])).toEqual(['Clean sheet', '1 goal']);
    expect(facts('', [0, 0])).toEqual([]);
  });

  it('an order that does not add up to the score tells nothing of the course', () => {
    expect(facts('RYY', [5, 1])).toEqual(['6 goals']);
    expect(facts('', [2, 1])).toEqual(['3 goals']);
  });
});

describe('goalKinds: the goals by kind and team (S10.150)', () => {
  it('counts goals, not their weight; an own goal goes to the other team, as in the score', () => {
    expect(
      goalKinds(
        [
          stat('a', 'Y', { goalsByFoot: 2, goalsByHead: 1, goalsByOwn: 1 }),
          stat('b', 'Y', { goalsByFoot: 1 }),
          stat('x', 'R', { goalsByHead: 2 }),
        ] as never,
        ['Y', 'R'],
      ),
    ).toEqual([
      { kind: 'goal', label: 'Goal', a: 3, b: 0 },
      { kind: 'head', label: 'Header', a: 1, b: 2 },
      { kind: 'own', label: 'Own goal', a: 0, b: 1 },
    ]);
  });

  it('a game without goals has no kinds', () => {
    expect(goalKinds([stat('a', 'Y')] as never, ['Y', 'R'])).toEqual([]);
  });
});

describe('gameView: the feed of the goals and the MVP (S10.150)', () => {
  const events = [
    { ...goal(1, 'Y', 'a', 'head'), assistIds: ['t', 'i'] },
    { ...goal(2, 'R', 'a', 'own'), assistIds: ['x'] },
    { ...goal(3, 'Y', 'a'), assistIds: ['t'] },
  ];

  it('a goal has its author, kind, assists and the points of the author; an assist before a header is double', () => {
    const v = gameView(game({ events }), names, 'Positional');
    expect(v.timeline[0]).toMatchObject({
      author: 'Anna',
      authorId: 'a',
      kind: 'header',
      assists: [
        { id: 't', name: 'Tom' },
        { id: 'i', name: 'Ivo' },
      ],
      assistLabel: 'assists',
      assistDouble: true,
      delta: '+2',
    });
    expect(v.timeline[1]).toMatchObject({
      kind: 'own goal',
      assists: [{ id: 'x', name: 'Xan' }],
      assistLabel: 'with',
      assistDouble: false,
      delta: '−1',
    });
    expect(v.timeline[2]).toMatchObject({
      assistLabel: 'assist',
      assistDouble: false,
      delta: '+1',
    });
  });

  it('ANCIENT takes no points for an own goal, and so does a season before S26/27 (GLOSSARY)', () => {
    expect(gameView(game({ events }), names).timeline[1].delta).toBe('0');
    expect(
      gameView(game({ events, season: 2026 }), names, 'Positional').timeline[1]
        .delta,
    ).toBe('0');
  });

  it('after a header an own goal and a penalty weigh 2, and the feed names the player of the attack (S10.222)', () => {
    const headed = [
      {
        ...goal(1, 'Y', 'x', 'own'),
        assistIds: ['t'],
        attack: 'head',
        attackerId: 'a',
      },
      {
        ...goal(2, 'Y', 'a', 'penalty'),
        assistIds: [],
        attack: 'foot',
        attackerId: 'a',
      },
    ] as never[];
    const v = gameView(game({ events: headed }), names, 'Positional');
    expect(v.timeline[0]).toMatchObject({
      kind: 'own goal after a header',
      attacker: { id: 'a', name: 'Anna' },
      attackerLabel: 'last touch',
      assistLabel: 'assist',
      assistDouble: true,
      delta: '−2',
      score: '2 : 0',
    });
    expect(v.timeline[1]).toMatchObject({
      kind: 'penalty',
      attackerLabel: 'fouled',
      assistDouble: false,
      delta: '+1',
      score: '3 : 0',
    });
  });

  it('the legend names penalties and own goals only where they exist', () => {
    const terms = (over: Record<string, unknown>) =>
      gameView(game(over), names).legend.map(l => l.term);
    expect(terms({})).toEqual([
      'Goal',
      'Header ×2',
      'Penalty',
      'Assist',
      'Own goal',
    ]);
    expect(terms({ season: 2026 })).toEqual(['Goal', 'Header ×2', 'Assist']);
  });

  it('an MVP says why: the leader by goals, by assists or both; the others say nothing', () => {
    const v = gameView(
      game({
        metadata: {
          mvpListIds: ['x', 'a', 't'],
          mvpByGoalsIds: ['a', 't'],
          mvpByAssistsIds: ['t'],
        },
      }),
      names,
    );
    expect(Object.fromEntries(v.mvp.map(m => [m.id, m.reason]))).toEqual({
      x: '',
      a: 'Leader by goals',
      t: 'Leader by goals and by assists',
    });
  });
});

describe('gameView: the fans of the game (S10.141)', () => {
  it('the duel names the captains in full and their teams too (S10.95)', () => {
    const v = duelView(
      {
        season: 2026,
        number: 7,
        playedAt: new Date(2026, 1, 7),
        upcoming: true,
        captains: [
          { playerId: 'a', color: 'yellow' },
          { playerId: 'x', color: 'red' },
        ],
        ancient: {},
      } as unknown as Parameters<typeof duelView>[0],
      new Map([
        ['a', 'Anna O.'],
        ['x', 'Xan P.'],
      ]),
      'Ancient',
    );

    expect([v.a.name, v.a.team]).toEqual(['Anna O.', 'Team Anna O.']);
    expect([v.b.name, v.b.team]).toEqual(['Xan P.', 'Team Xan P.']);
  });

  it('a player is named by the name the page knows and links to his page, anyone else is text', () => {
    const v = gameView(
      game({
        fans: [
          // A visitor gets no accounts, the staff does (S13.7)
          { name: 'old-nick', playerId: 'f' },
          { userId: 'u-g', name: 'Anna O.', playerId: null },
        ],
      }),
      new Map([...names, ['f', 'Fred']]),
    );
    expect(v.fans).toEqual([
      { key: 0, name: 'Fred', playerId: 'f', deceased: false, games: 0 },
      { key: 1, name: 'Anna O.', playerId: null, deceased: false, games: 0 },
    ]);
  });

  it('a player the page does not know keeps the name of the server; no fans, an empty list', () => {
    const v = gameView(
      game({ fans: [{ userId: 'u-z', name: 'Former player', playerId: 'z' }] }),
      names,
    );
    expect(v.fans).toEqual([
      {
        key: 0,
        name: 'Former player',
        playerId: 'z',
        deceased: false,
        games: 0,
      },
    ]);
    expect(gameView(game(), names).fans).toEqual([]);
  });

  it('the author of the story wears the mark of a fan when he is one', () => {
    expect(gameView(game({ storyAuthorFan: true }), names).storyAuthorFan).toBe(
      true,
    );
    expect(gameView(game(), names).storyAuthorFan).toBe(false);
  });
});

describe('the forecast of a game (S10.149)', () => {
  const forecast = {
    ancient: { expected: [60, 40], real: [70, 30] },
    positional: { expected: [55, 45], real: [90, 10] },
  };
  const metadata = {
    captainFirstDraft: 'a',
    captainSecondDraft: 'x',
    forecast,
  };

  it('is of the chosen system', () => {
    const g = game({ metadata });
    expect(gameView(g, new Map()).forecast?.expected).toEqual([60, 40]);
    expect(gameView(g, new Map(), 'Positional').forecast?.real).toEqual([
      90, 10,
    ]);
  });

  it('turns with the teams when the first draft is the second team', () => {
    const g = game({
      metadata: {
        ...metadata,
        captainFirstDraft: 'x',
        captainSecondDraft: 'a',
      },
    });
    expect(gameView(g, new Map()).forecast?.expected).toEqual([40, 60]);
  });

  it('the points and the squads turn too, an unexpected win is named (S10.237)', () => {
    const pair = [1, 2];
    const g = game({
      metadata: {
        ...metadata,
        captainFirstDraft: 'x',
        captainSecondDraft: 'a',
        forecast: {
          ancient: {
            ...forecast.ancient,
            points: { expected: pair, real: [3, 4] },
            squads: {
              goals: pair,
              conceded: pair,
              plusMinus: pair,
              balance: pair,
            },
          },
          winnerExpected: 37,
        },
      },
    });
    const view = gameView(g, new Map()).forecast;
    expect(view?.numbers.points).toEqual({ expected: [2, 1], real: [4, 3] });
    expect(view?.numbers.squads?.conceded).toEqual([2, 1]);
    expect(view?.upset).toBe(37);
  });

  it('a win the forecast gave more than 37% is no surprise', () => {
    const g = game({
      metadata: { ...metadata, forecast: { ...forecast, winnerExpected: 38 } },
    });
    expect(gameView(g, new Map()).forecast?.upset).toBeNull();
    expect(gameView(game({ metadata }), new Map()).forecast?.upset).toBeNull();
  });

  it('is absent in a game without a snapshot', () => {
    expect(gameView(game({ metadata: {} }), new Map()).forecast).toBeNull();
  });
});

describe('the game in the language of the page (S10.210)', () => {
  afterEach(() => showLanguage('en'));

  it('the goals, the halves, the medal and the transfer are in Russian', async () => {
    showLanguage('ru');
    await loadTexts('ru');
    const v = gameView(
      game({ events: [{ ...goal(1, 'Y', 'a', 'head'), assistIds: ['t'] }] }),
      names,
      'Positional',
    );
    expect(v.timeline[0]).toMatchObject({
      kind: 'гол головой',
      assistLabel: 'передача:',
      team: 'Команда Anna',
    });
    expect(v.squads[0].draft).toBe('Первый драфт');
    const players = v.squads.flatMap(s => s.players);
    expect(players.find(p => p.id === 'x')?.medal).toBe('Золото MVP');
    expect(players.map(p => p.transfer).filter(Boolean)).toEqual([
      'Перешёл · здесь 1\u2011й\u00A0тайм',
      'Перешёл · здесь 2\u2011й\u00A0тайм',
    ]);
  });
});
