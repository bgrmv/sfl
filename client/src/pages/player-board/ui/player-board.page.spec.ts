import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MediaService } from '@entities/media';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { TagsService } from '@entities/tag';
import {
  RATING_SYSTEM_KEY,
  RatingSystemStore,
} from '@shared/store/rating-system.store';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlayerBoardPageComponent } from './player-board.page';

function open(
  error: string | null,
  players: { id: string }[] = [],
  service: object = {},
) {
  const load = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: TagsService, useValue: { list: () => of([]) } },
    ],
  });
  TestBed.overrideComponent(PlayerBoardPageComponent, {
    set: {
      providers: [
        { provide: PlayersService, useValue: service },
        {
          provide: PlayersStatsStore,
          useValue: {
            loading: signal(false),
            error: signal(error),
            playersEntities: signal(players),
            load,
          },
        },
        { provide: MediaService, useValue: { find: () => of([]) } },
      ],
    },
  });
  const fixture = TestBed.createComponent(PlayerBoardPageComponent);
  fixture.componentRef.setInput('id', players[0]?.id ?? 'nobody');
  fixture.detectChanges();
  return {
    el: fixture.nativeElement as HTMLElement,
    load,
    detect: () => {
      TestBed.tick();
      fixture.detectChanges();
    },
  };
}

describe('PlayerBoardPageComponent: no player to show (S8.5)', () => {
  it('an unknown player says not found and leads to the list', () => {
    const { el } = open(null);
    expect(el.textContent).toContain('Player not found');
    expect(el.querySelector('sfl-state a[href="/stats"]')).not.toBeNull();
  });

  it('a failed request is an error with a retry, not a missing player', () => {
    const { el, load } = open('No connection');
    expect(el.textContent).not.toContain('Player not found');
    expect(el.querySelector('sfl-state[data-kind="error"]')).not.toBeNull();

    el.querySelector<HTMLButtonElement>('sfl-state button')!.click();
    expect(load).toHaveBeenCalledOnce();
  });
});

describe('PlayerBoardPageComponent: the charts of the season (S10.163)', () => {
  afterEach(() => localStorage.removeItem(RATING_SYSTEM_KEY));

  const games = {
    season: 2027,
    lastNumber: 3,
    games: [
      {
        id: 'g1',
        number: 1,
        ancient: { totalPoints: 3, outcome: 'W' },
        positional: { totalPoints: 7, outcome: 'W' },
      },
      {
        id: 'g3',
        number: 3,
        ancient: { totalPoints: 1, outcome: 'L' },
        positional: { totalPoints: -4, outcome: 'L' },
      },
    ],
  };
  const rating = { plusMinus: 0, lastResult: 0, totalPoints: 4 };
  const season = {
    totalGames: 2,
    totalWonGames: 1,
    totalDraws: 0,
    totalLostGames: 1,
    totalGoals: 4,
    totalGoalsByFoot: 4,
    totalGoalsByHead: 0,
    totalGoalsByPenalty: 0,
    totalGoalsByOwn: 0,
    totalAssists: 0,
    totalMvp: 0,
    totalPlayedAsCaptain: 0,
    totalPlayedAsFirstDraft: 2,
    totalPlayedAsSecondDraft: 0,
    gamesIds: ['g1', 'g3'],
    gamesResults: [1, -1],
    gamesMaxWinStreak: 1,
    captainedGamesIds: [],
    ancientRatingSystem: rating,
    positionalRatingSystem: rating,
  };
  const player = {
    id: 'anna',
    nickname: 'Anna',
    metadata: { bySeason: { '2027': season }, byCareer: season },
  };

  it('draws the points of each game and the Saturdays from the answer of the server', () => {
    const seasonGames = vi.fn(() => of(games));
    const { el, detect } = open(null, [player], { seasonGames });
    detect();
    expect(seasonGames).toHaveBeenCalledWith('anna', '2027');

    const values = () =>
      [...el.querySelectorAll('sfl-bars .k-num')].map(x => x.textContent);
    expect(values()).toEqual(['3', '1']);
    // The ancient system takes no points for an own goal
    expect(el.textContent).not.toContain('Own goals (−1 each)');
    const cells = [...el.querySelectorAll('.sat li')];
    expect(cells.slice(0, 4).map(x => x.className.trim())).toEqual([
      'played win',
      'missed',
      'played',
      'future',
    ]);

    TestBed.inject(RatingSystemStore).choose('Positional');
    detect();
    expect(values()).toEqual(['7', '-4']);
    expect(el.textContent).toContain('Own goals (−1 each)');
    expect(el.querySelector('.sat li')?.textContent?.trim()).toBe('7');
  });

  it('a failed request is an error with a retry, not an empty chart', () => {
    const seasonGames = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValue(of(games));
    const { el, detect } = open(null, [player], { seasonGames });
    detect();
    expect(el.textContent).toContain('The games did not load');
    expect(el.querySelector('sfl-bars')).toBeNull();

    el.querySelector<HTMLButtonElement>(
      'sfl-state[data-kind="error"] button',
    )!.click();
    detect();
    expect(el.querySelectorAll('sfl-bars .bar')).toHaveLength(2);
  });
});
