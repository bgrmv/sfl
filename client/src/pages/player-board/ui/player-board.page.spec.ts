import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MediaService } from '@entities/media';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { TagsService } from '@entities/tag';
import {
  FEATURE_FLAGS,
  FEATURES,
  type FeatureKey,
} from '@shared/config/feature-flags';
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
  off: FeatureKey[] = [],
) {
  const load = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: TagsService, useValue: { list: () => of([]) } },
      {
        provide: FEATURE_FLAGS,
        useValue: {
          ...FEATURES,
          ...Object.fromEntries(
            off.map(flag => [flag, { ...FEATURES[flag], enabled: false }]),
          ),
        },
      },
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

describe('PlayerBoardPageComponent: header, seasons and the captain tab (S10.29)', () => {
  afterEach(() => localStorage.removeItem(RATING_SYSTEM_KEY));

  const metadata = (points: number, extra: object = {}) => ({
    totalGames: 2,
    totalWonGames: 1,
    totalDraws: 0,
    totalLostGames: 1,
    totalGoals: 4,
    totalAssists: 0,
    totalMvp: 0,
    totalPlayedAsFirstDraft: 2,
    totalPlayedAsSecondDraft: 0,
    gamesIds: ['g1', 'g2'],
    gamesResults: [1, -1],
    captainedGamesIds: ['g1'],
    ancientRatingSystem: {
      plusMinus: 3,
      lastResult: 1,
      totalPoints: points,
      gamesOutcomes: ['W', 'L'],
    },
    ...extra,
  });
  const positional = {
    plusMinus: 5,
    lastResult: 2,
    totalPoints: 21,
    gamesOutcomes: ['L', 'L'],
  };
  const captain = {
    id: 'boris',
    nickname: 'Boris',
    metadata: {
      bySeason: {
        '2027': metadata(8, { positionalRatingSystem: positional }),
        '2026': metadata(13),
      },
      byCareer: metadata(21, { positionalRatingSystem: positional }),
    },
  };
  const service = { seasonGames: () => of(null) };
  const button = (el: HTMLElement, text: string) =>
    [...el.querySelectorAll<HTMLElement>('button, [role="tab"], label')].find(
      x => x.textContent?.trim() === text,
    );
  const seasonRows = (el: HTMLElement) =>
    [...el.querySelectorAll('tbody tr')].map(tr =>
      [...tr.querySelectorAll('td')].map(td => td.textContent?.trim()),
    );

  it('the link to compare goes away with the page it opens', () => {
    expect(
      open(null, [captain], service).el.querySelector('a[href="/compare"]'),
    ).not.toBeNull();
    TestBed.resetTestingModule();
    const { el } = open(null, [captain], service, ['FF_PAGE_COMPARE']);
    expect(el.querySelector('h1')?.textContent).toContain('Boris');
    expect(el.querySelector('a[href="/compare"]')).toBeNull();
  });

  it('a season before S26/27 keeps its ancient numbers when the positional system is chosen', () => {
    localStorage.setItem(RATING_SYSTEM_KEY, 'Positional');
    const { el } = open(null, [captain], service);
    const rows = seasonRows(el);
    expect(rows.map(r => r[4])).toEqual(['21', '13']);
    expect(rows[1][5]).toBe('+3');
  });

  it('the captain tab counts each season in its own system and has no draft of the player', () => {
    localStorage.setItem(RATING_SYSTEM_KEY, 'Positional');
    const { el, detect } = open(null, [captain], service, [
      'FF_PLAYER_CAPTAIN_H2_H',
    ]);
    button(el, 'As captain')!.click();
    detect();
    const lines = [...el.querySelectorAll('.k-list li')].map(li =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(lines[0]).toContain('0 W · 0 D · 1 L · 0%');
    expect(lines[1]).toContain('1 W · 0 D · 0 L · 100%');
    expect(el.querySelector('sfl-split-bar')).toBeNull();
  });

  it('there is no captain tab when nothing is on in it', () => {
    const { el } = open(null, [captain], service, [
      'FF_PLAYER_CAPTAIN_TAB',
      'FF_PLAYER_CAPTAIN_H2_H',
    ]);
    expect(button(el, 'Player')).toBeDefined();
    expect(button(el, 'As captain')).toBeUndefined();
  });

  it('all time says what the charts show and opens the last season (S10.167)', () => {
    const { el, detect } = open(null, [captain], service);
    button(el, 'All time')!.click();
    detect();
    expect(el.textContent).toContain('One season at a time');
    expect(el.textContent).not.toContain('is shown for one season');
    const show = button(el, 'Show S26/27');
    expect(show).toBeDefined();
    show!.click();
    detect();
    expect(el.textContent).not.toContain('One season at a time');
  });

  it('a player without games: what will be here, when, and where to go (S10.167)', () => {
    const newcomer = {
      ...captain,
      metadata: { bySeason: {}, byCareer: undefined },
    };
    const { el } = open(null, [newcomer], service);
    const state = [...el.querySelectorAll('sfl-state')].find(s =>
      s.textContent?.includes('No games yet'),
    );
    expect(state?.textContent).toContain('The next Saturday is');
    expect(state?.querySelector('a[href="/games"]')).not.toBeNull();
  });
});
