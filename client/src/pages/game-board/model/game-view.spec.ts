import { describe, expect, it } from 'vitest';
import { gameView } from './game-view';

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
    expect(v.halves!.map(h => [h.title, h.a, h.b, h.goals.length])).toEqual([
      ['1st half', 2, 0, 2],
      ['2nd half', 0, 1, 1],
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
      medal: 'Gold',
      medalPlace: 1,
      halves: 'GK → DEF',
      captain: true,
    });
    expect(by(yellow, 'a').halves).toBe('');
    expect(v.mvp).toEqual([{ id: 'x', name: 'Xan', place: 1, medal: 'Gold' }]);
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

describe('gameView: the fans of the game (S10.141)', () => {
  it('a player is named by the nickname the page knows and links to his page, anyone else is text', () => {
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
      { key: 0, name: 'Fred', playerId: 'f' },
      { key: 1, name: 'Anna O.', playerId: null },
    ]);
  });

  it('a player the page does not know keeps the name of the server; no fans, an empty list', () => {
    const v = gameView(
      game({ fans: [{ userId: 'u-z', name: 'Former player', playerId: 'z' }] }),
      names,
    );
    expect(v.fans).toEqual([{ key: 0, name: 'Former player', playerId: 'z' }]);
    expect(gameView(game(), names).fans).toEqual([]);
  });

  it('the author of the story wears the mark of a fan when he is one', () => {
    expect(gameView(game({ storyAuthorFan: true }), names).storyAuthorFan).toBe(
      true,
    );
    expect(gameView(game(), names).storyAuthorFan).toBe(false);
  });
});
