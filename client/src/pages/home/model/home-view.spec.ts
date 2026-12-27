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
    expect(lastGames(games, new Map(), new Map(), 1)).toHaveLength(1);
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

  it('the strip counts the wins of the colours, not of the drafts', () => {
    const strip = seasonStrip([
      cell(1, { side: 0 }),
      cell(2, { side: 1 }),
      cell(3, { side: 1 }),
      cell(4, { side: null }),
      cell(5, { state: 'missed', score: null }),
      cell(6, { state: 'skipped', score: null }),
      cell(7, { state: 'next', score: null }),
      cell(8, { state: 'future', score: null }),
    ]);
    expect(strip).toMatchObject({ played: 4, total: 8 });
    expect(strip.cells[0].title).toBe('Game 1 · 2 January 2027 · 2:1');
    expect(strip.legend.map(l => l.text)).toEqual([
      'Yellow won 1',
      'Red won 2',
      'Draws 1',
      'Not published 1',
      'No game 1',
      'Next Saturday',
    ]);
  });
});
