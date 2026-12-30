import type { IGameDTO } from '@entities/game';
import type { PlayerLike } from '@entities/player';
import type { RibbonCell } from '@shared/ui/kit';
import { describe, expect, it } from 'vitest';
import { lastGames, seasonStrip, winRuns } from './home-view';

const game = (number: number, status = 'published', season = 2027) =>
  ({
    number,
    season,
    status,
    playedAt: new Date(season - 1, 11, number),
    teams: [
      { id: 'Y', name: 'BMW', color: 'YELLOW' },
      { id: 'R', name: 'HONDA', color: 'RED' },
    ],
    statistics: [],
    metadata: { scoreFirstDraft: number, scoreSecondDraft: 0 },
  }) as unknown as IGameDTO;

const player = (id: string, results: number[]) =>
  ({
    id,
    displayName: id,
    number: 7,
    metadata: {
      bySeason: {
        2027: {
          totalGames: results.length,
          gamesResults: results,
          ancientRatingSystem: {},
        },
      },
    },
  }) as unknown as PlayerLike;

const cell = (number: number, over: Partial<RibbonCell>): RibbonCell => ({
  number,
  date: '2 January 2027',
  state: 'played',
  score: '2:1',
  mark: '',
  link: null,
  ...over,
});

describe('Home (S10.199)', () => {
  it('the newest published game goes first, whatever the season', () => {
    const games = [
      game(1),
      game(3, 'draft'),
      game(2),
      game(9, 'published', 2026),
    ];
    expect(lastGames(games, new Map()).map(g => g.number)).toEqual([2, 1, 9]);
    expect(lastGames(games, new Map(), 1)).toHaveLength(1);
    expect(lastGames([], new Map())).toEqual([]);
  });

  it('a run is two wins or more up to the last game, the longest first', () => {
    const runs = winRuns(
      [
        player('Otter', [1, 1]),
        player('Wolf', [-1, 1, 1, 1]),
        player('Lynx', [1, 1, 0]),
        player('Bear', [-1, 1]),
        { id: 'x', displayName: 'New' } as PlayerLike,
      ],
      '2027',
      'Ancient',
    );
    expect(runs.map(r => [r.name, r.wins])).toEqual([
      ['Wolf', 3],
      ['Otter', 2],
    ]);
  });

  const people = new Map([
    ['a', { label: 'Otter O.', avatar: '/a.webp', letters: 'OO' }],
    ['b', { label: 'Wolf W.', avatar: null, letters: 'WW' }],
  ]);

  it('a win shows the captain of the winners, the legend counts it (S10.233)', () => {
    const strip = seasonStrip(
      [
        cell(1, { side: 0, captain: 'a', winner: 'Team Otter O.' }),
        cell(2, { side: 1, captain: 'b' }),
        cell(3, { side: 0, captain: 'b' }),
        cell(4, { side: null, mark: '=' }),
        cell(5, { state: 'missed', score: null }),
        cell(6, { state: 'skipped', score: null }),
        cell(7, { state: 'next', score: null }),
        cell(8, { state: 'future', score: null }),
      ],
      people,
    );
    expect(strip).toMatchObject({ played: 4, total: 8 });
    expect(strip.cells.map(c => c.face?.id)).toEqual([
      'a',
      'b',
      'b',
      ...Array(5).fill(undefined),
    ]);
    expect(strip.cells[0].face).toMatchObject({
      name: 'Otter O.',
      src: '/a.webp',
      letters: 'OO',
    });
    expect(strip.legend.map(l => `${l.face?.name ?? ''}|${l.text}`)).toEqual([
      'Wolf W.|2 wins',
      'Otter O.|1 win',
      '|Draws 1',
      '|Not published 1',
      '|No game 1',
      '|Next Saturday',
    ]);
  });

  it('a cell says in words what happened and leads to its game (S10.233)', () => {
    const link = '/games/details/2027/1';
    const { cells } = seasonStrip(
      [
        cell(1, { side: 0, captain: 'a', winner: 'Team Otter O.', link }),
        cell(2, { side: null, mark: '=', score: '2:2', link }),
        cell(3, { state: 'draft', score: null, link }),
        cell(4, { state: 'future', score: null }),
      ],
      people,
    );
    expect(cells.map(c => c.title)).toEqual([
      'Game 1 · 2 January 2027 · 2:1, Team Otter O. won',
      'Game 2 · 2 January 2027 · 2:2, draw',
      'Game 3 · 2 January 2027 · waiting for others to confirm',
      'Game 4 · 2 January 2027 · planned',
    ]);
    expect(cells.map(c => c.link)).toEqual([link, link, link, null]);
  });

  it('a win without a known captain keeps the colour of the team', () => {
    const strip = seasonStrip([
      cell(1, { side: 0, mark: 'BMW' }),
      cell(2, { side: 1, captain: 'gone', mark: 'HONDA' }),
    ]);
    expect(strip.cells.map(c => c.mark)).toEqual(['yellow', 'red']);
    expect(strip.legend.map(l => l.text)).toEqual([
      'Yellow won 1',
      'Red won 1',
    ]);
  });
});
