import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameService } from '@entities/game';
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

const NO_RECORD = { games: 0, won: 0, draws: 0, lost: 0 };
const NO_SYSTEM = {
  style: [],
  opponents: [],
  allies: [],
  colors: { yellow: NO_RECORD, red: NO_RECORD },
};
const NO_PROFILE = { positions: [], ancient: NO_SYSTEM, positional: null };

function open(
  error: string | null,
  players: { id: string }[] = [],
  service: object = {},
  off: FeatureKey[] = [],
  summary = false,
  friendly: object[] = [],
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
            [
              ...off,
              ...(summary ? [] : (['FF_PUBLIC_PLAYER_SUMMARY'] as const)),
            ].map(flag => [flag, { ...FEATURES[flag], enabled: false }]),
          ),
        },
      },
    ],
  });
  TestBed.overrideComponent(PlayerBoardPageComponent, {
    set: {
      providers: [
        {
          provide: PlayersService,
          useValue: { profile: () => of(NO_PROFILE), ...service },
        },
        { provide: GameService, useValue: { find: () => of(friendly) } },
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
    displayName: 'Anna',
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
    expect(el.textContent).not.toContain('Own goals (−1 each');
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
    expect(el.textContent).toContain('Own goals (−1 each');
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
    displayName: 'Boris',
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
    const { el } = open(null, [captain], service, ['FF_PUBLIC_PAGE_COMPARE']);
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
      'FF_PUBLIC_PLAYER_CAPTAIN_H2_H',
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
      'FF_PUBLIC_PLAYER_CAPTAIN_TAB',
      'FF_PUBLIC_PLAYER_CAPTAIN_H2_H',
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
      newcomer: true,
      metadata: { bySeason: {}, byCareer: undefined },
    };
    const { el } = open(null, [newcomer], service);
    expect(
      [...el.querySelectorAll('sfl-player-header sfl-badge')].map(b =>
        b.textContent?.trim(),
      ),
    ).toContain('New');
    const state = [...el.querySelectorAll('sfl-state')].find(s =>
      s.textContent?.includes('No games yet'),
    );
    expect(state?.textContent).toContain('The next Saturday is');
    expect(state?.querySelector('a[href="/games"]')).not.toBeNull();
  });
});

describe('PlayerBoardPageComponent: how the player plays (S10.58)', () => {
  afterEach(() => localStorage.removeItem(RATING_SYSTEM_KEY));

  const season = {
    totalGames: 8,
    totalWonGames: 5,
    totalDraws: 1,
    totalLostGames: 2,
    totalGoals: 4,
    totalAssists: 0,
    totalMvp: 0,
    gamesIds: ['g1'],
    gamesResults: [1],
    captainedGamesIds: [],
    ancientRatingSystem: { plusMinus: 3, lastResult: 1, totalPoints: 8 },
    positionalRatingSystem: { plusMinus: 3, lastResult: 1, totalPoints: 8 },
  };
  const players = [
    {
      id: 'anna',
      displayName: 'Anna',
      metadata: { bySeason: { '2027': season }, byCareer: season },
    },
    { id: 'wolf', displayName: 'Wolf' },
    { id: 'lynx', displayName: 'Lynx' },
  ];
  const system = (won: number) => ({
    style: [
      { axis: 'goals', value: won / 10, average: 0.5 },
      { axis: 'wins', value: 1, average: 0.5 },
      { axis: 'mvp', value: 0, average: 0 },
    ],
    opponents: [{ playerId: 'wolf', games: 10, won, draws: 0, lost: 10 - won }],
    allies: [{ playerId: 'lynx', games: 5, won: 4, draws: 1, lost: 0 }],
    colors: {
      yellow: { games: 10, won, draws: 0, lost: 10 - won },
      red: { games: 5, won: 4, draws: 1, lost: 0 },
    },
  });
  const answer = {
    positions: [
      { role: 'FWD', games: 3 },
      { role: 'DEF', games: 1 },
    ],
    ancient: system(2),
    positional: system(1),
  };
  const section = (el: HTMLElement, title: string) =>
    [...el.querySelectorAll('sfl-section, sfl-card')].find(
      s => s.querySelector('h2, h3')?.textContent?.trim() === title,
    );
  const text = (e?: Element) => e?.textContent?.replace(/\s+/g, ' ') ?? '';

  it('shows the answer of the server in the chosen system', () => {
    const profile = vi.fn(() => of(answer));
    const service = { profile, seasonGames: () => of(null) };
    const { el, detect } = open(null, players, service);
    detect();
    expect(profile).toHaveBeenCalledWith('anna', '2027');
    const radar = () =>
      el.querySelector('sfl-radar svg')?.getAttribute('aria-label');
    expect(radar()).toContain('Goals 20%');

    const hard = section(el, 'Toughest opponents');
    expect(text(hard)).toContain('Wolf');
    expect(text(hard)).toContain('2–0–8');
    expect(text(hard)).toContain('20%');
    expect(hard?.querySelector('a[href="/players/wolf"]')).not.toBeNull();
    expect(text(section(el, 'Best allies'))).toContain('80%');

    const teams = text(section(el, 'Positions and teams'));
    expect(teams).toContain('Forward');
    expect(teams).toContain('75%');
    expect(teams).toContain('Yellow');
    expect(teams).toContain('4–1–0');

    TestBed.inject(RatingSystemStore).choose('Positional');
    detect();
    expect(radar()).toContain('Goals 10%');
    expect(text(section(el, 'Toughest opponents'))).toContain('1–0–9');
  });

  it('too few games of a season: says so and opens the career', () => {
    const profile = vi.fn((_: string, key: string) =>
      of(key === 'all' ? answer : NO_PROFILE),
    );
    const service = { profile, seasonGames: () => of(null) };
    const { el, detect } = open(null, players, service);
    detect();
    const rivals = section(el, 'Opponents and allies');
    expect(text(rivals)).toContain('Not enough games yet');
    rivals!.querySelector<HTMLButtonElement>('sfl-state button')!.click();
    detect();
    expect(profile).toHaveBeenLastCalledWith('anna', 'all');
    expect(text(section(el, 'Toughest opponents'))).toContain('Wolf');
  });

  it('a failed request is an error with a retry', () => {
    const profile = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValue(of(answer));
    const service = { profile, seasonGames: () => of(null) };
    const { el, detect } = open(null, players, service);
    detect();
    const rivals = section(el, 'Opponents and allies');
    expect(text(rivals)).toContain('did not load');
    rivals!.querySelector<HTMLButtonElement>('sfl-state button')!.click();
    detect();
    expect(text(section(el, 'Toughest opponents'))).toContain('Wolf');
  });

  it('asks nothing when none of its blocks is on', () => {
    const profile = vi.fn(() => of(answer));
    const { detect } = open(
      null,
      players,
      { profile, seasonGames: () => of(null) },
      [
        'FF_PUBLIC_PLAYER_RADAR',
        'FF_PUBLIC_PLAYER_TEAMS',
        'FF_PUBLIC_PLAYER_RIVALS',
      ],
    );
    detect();
    expect(profile).not.toHaveBeenCalled();
  });
});

describe('PlayerBoardPageComponent: the summary first (S10.192)', () => {
  const rating = {
    plusMinus: 2,
    lastResult: 0,
    totalPoints: 4,
    totalWonGames: 1,
    gamesOutcomes: ['W', 'L'],
  };
  const metadata = {
    totalGames: 2,
    totalWonGames: 1,
    totalDraws: 0,
    totalLostGames: 1,
    totalGoals: 3,
    totalGoalsByFoot: 2,
    totalGoalsByHead: 1,
    totalGoalsByPenalty: 0,
    totalGoalsByOwn: 0,
    totalAssists: 1,
    totalMvp: 0,
    totalPlayedAsFirstDraft: 2,
    totalPlayedAsSecondDraft: 0,
    gamesIds: ['g1', 'g3'],
    gamesResults: [1, -1],
    gamesMaxWinStreak: 1,
    captainedGamesIds: ['g1'],
    ancientRatingSystem: rating,
  };
  const player = {
    id: 'anna',
    displayName: 'Anna',
    number: 9,
    newcomer: true,
    metadata: {
      bySeason: { '2026': metadata, '2027': metadata },
      byCareer: { ...metadata, totalGames: 4 },
    },
  };
  const games = {
    season: 2027,
    lastNumber: 12,
    games: [
      {
        id: 'g1',
        number: 1,
        ancient: { totalPoints: 3, outcome: 'W' },
        positional: null,
      },
      {
        id: 'g3',
        number: 3,
        ancient: { totalPoints: 1, outcome: 'L' },
        positional: null,
      },
    ],
  };
  const show = (off: FeatureKey[] = []) => {
    const page = open(
      null,
      [player],
      { seasonGames: () => of(games) },
      off,
      true,
    );
    page.detect();
    return page;
  };
  const words = (el: Element | null) =>
    el?.textContent?.replace(/\s+/g, ' ').trim();

  it('starts with the person and three numbers', () => {
    const { el } = show();
    const top = el.querySelector('sfl-player-top')!;
    expect(top.querySelector('h1')?.textContent).toContain('Anna');
    expect(top.querySelector('sfl-shirt')?.textContent).toContain('9');
    expect(words(top)).toContain('№ 9 · 4 games in 2 seasons');
    // The server marks a newcomer (S10.46)
    expect(words(top.querySelector('sfl-badge'))).toBe('New');
    expect([...top.querySelectorAll('.value')].map(x => x.textContent)).toEqual(
      ['1st', '3 + 1', '50%'],
    );
    expect(el.querySelector('sfl-player-header')).toBeNull();
  });

  it('every game of the season leads to its page, the missed ones too', () => {
    const { el } = show();
    const links = [...el.querySelectorAll('.columns a')];
    expect(links).toHaveLength(12);
    expect(links[0].getAttribute('href')).toBe('/games/details/2027/1');
    expect(links.slice(0, 3).map(a => a.getAttribute('aria-label'))).toEqual([
      'Game 1: 3 points, won',
      'Game 2: did not play',
      'Game 3: 1 point, lost',
    ]);
  });

  it('a phone gets the last ten games, the newest first, and the rest by a press', () => {
    const { el, detect } = show();
    const rows = () =>
      [...el.querySelectorAll('.rows .n')].map(x => x.textContent);
    expect(rows()).toHaveLength(10);
    expect(rows()[0]).toBe('Game 12');
    el.querySelector<HTMLButtonElement>('button.more')!.click();
    detect();
    expect(rows()).toHaveLength(12);
    expect(el.querySelector('button.more')).toBeNull();
  });

  it('without the page of a game the games are not links', () => {
    const { el } = show(['FF_PUBLIC_PAGE_GAME']);
    expect(el.querySelectorAll('.columns .cell')).toHaveLength(12);
    expect(el.querySelector('.columns a[href]')).toBeNull();
  });

  it('a press on a season opens it; all time keeps only the seasons', () => {
    const { el, detect } = show();
    const pressed = () =>
      words(el.querySelector('sfl-player-years [aria-pressed="true"] strong'));
    expect(pressed()).toBe('S26/27');
    el.querySelector<HTMLButtonElement>('sfl-player-years button')!.click();
    detect();
    expect(pressed()).toBe('S25/26');
    const select = el.querySelector<HTMLSelectElement>('select.season')!;
    select.value = 'All time';
    select.dispatchEvent(new Event('change'));
    detect();
    expect(pressed()).toBeUndefined();
    expect(el.querySelector('sfl-player-saturdays')).toBeNull();
  });
});

describe('the friendly games of a player (S10.228)', () => {
  const player = { id: 'p1', displayName: 'Anna', user: {} };
  const friendly = {
    season: 2027,
    statistics: [
      {
        playerId: 'p1',
        goalsByFoot: 1,
        goalsByHead: 1,
        goalsByPenalty: 0,
        assists: 3,
      },
    ],
  };
  const line = (el: HTMLElement) => el.querySelector('[data-friendly]');

  it('have their own line, apart from the numbers', () => {
    const { el } = open(null, [player], {}, [], false, [friendly]);
    expect(line(el)?.textContent).toContain('goals: 2 · assists: 3');
    expect(line(el)?.textContent).toContain('1 game');
  });

  it('nobody without them has the line, nor anybody when they are off', () => {
    expect(line(open(null, [player]).el)).toBeNull();
    TestBed.resetTestingModule();
    const off = open(null, [player], {}, ['FF_PUBLIC_GAMES_FRIENDLY'], false, [
      friendly,
    ]);
    expect(line(off.el)).toBeNull();
  });
});
