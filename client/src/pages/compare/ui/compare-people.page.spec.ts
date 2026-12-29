import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  PlayersService,
  PlayersStatsStore,
  type PlayerLike,
} from '@entities/player';
import {
  FEATURE_FLAGS,
  FEATURES,
  type FeatureKey,
} from '@shared/config/feature-flags';
import { RATING_SYSTEM_KEY } from '@shared/store/rating-system.store';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';
import type { PlayerStyleAxis, SystemComparison } from '@sfl/schemas';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ComparePeoplePageComponent } from './compare-people.page';

const text = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const season = (points: number, captained: string[] = []) => ({
  totalGames: 2,
  totalGoals: 1,
  totalAssists: 0,
  totalMvp: 0,
  gamesIds: ['g1', 'g2'],
  captainedGamesIds: captained,
  gamesResults: [1, -1],
  ancientRatingSystem: {
    totalPoints: points,
    plusMinus: 0,
    lastResult: 0,
    gamesOutcomes: ['W', 'L'],
  },
  positionalRatingSystem: {
    totalPoints: points * 2,
    plusMinus: 0,
    lastResult: 0,
    gamesOutcomes: ['W', 'L'],
  },
});
const player = (id: string, points: number, captained?: string[]) => ({
  id,
  displayName: id.toUpperCase(),
  metadata: {
    bySeason: { 2027: season(points, captained) },
    byCareer: season(points, captained),
  },
});
const PLAYERS = [
  player('anna', 9),
  player('wolf', 7, ['g1']),
  player('lynx', 5, ['g1', 'g2']),
  {
    ...player('old', 3),
    metadata: { bySeason: { 2026: season(3) }, byCareer: season(3) },
  },
];

const record = (games: number, won: number, draws: number, lost: number) => ({
  games,
  won,
  draws,
  lost,
});
const last = {
  id: 'g1',
  season: 2027,
  number: 4,
  playedAt: '2026-12-26T00:00:00.000Z',
  together: false,
  scoreA: 3,
  scoreB: 1,
};
const captain = {
  first: record(1, 1, 0, 0),
  second: record(0, 0, 0, 0),
  goalsFor: 3,
  goalsAgainst: 1,
};
const style = (goals: number, mvp: number): PlayerStyleAxis[] => [
  { axis: 'goals', value: goals, average: 0.5 },
  { axis: 'mvp', value: mvp, average: 0.5 },
];
const COMPARISON: SystemComparison = {
  style: { a: style(1, 0.2), b: style(0.4, 0.6) },
  against: record(7, 4, 1, 2),
  together: record(5, 3, 0, 2),
  last: [last],
  captains: {
    meetings: record(2, 1, 1, 0),
    last: [],
    a: captain,
    b: { ...captain, second: record(1, 0, 0, 1) },
  },
};
const ANSWER = {
  ancient: COMPARISON,
  positional: {
    ...COMPARISON,
    against: record(1, 1, 0, 0),
    style: { a: style(0.9, 0.2), b: style(0.4, 0.6) },
  },
};

const COMPARE_FLAGS = [
  'FF_PUBLIC_COMPARE_PEOPLE',
  'FF_PUBLIC_COMPARE_TOGETHER',
  'FF_PUBLIC_COMPARE_BARS',
  'FF_PUBLIC_COMPARE_RADAR',
] as const;

type Compare = PlayersService['compare'];

async function open(
  url = '/compare',
  {
    compare = vi.fn<Compare>(() => of(ANSWER)),
    off = [] as FeatureKey[],
    players = PLAYERS as PlayerLike[],
  } = {},
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'compare', component: ComparePeoplePageComponent },
      ]),
      {
        provide: FEATURE_FLAGS,
        useValue: {
          ...FEATURES,
          ...Object.fromEntries(
            COMPARE_FLAGS.map(f => [
              f,
              { ...FEATURES[f], enabled: !off.includes(f) },
            ]),
          ),
        },
      },
    ],
  });
  TestBed.overrideComponent(ComparePeoplePageComponent, {
    set: {
      providers: [
        { provide: PlayersService, useValue: { compare } },
        {
          provide: PlayersStatsStore,
          useValue: {
            loading: signal(false),
            playersEntities: signal(players),
          },
        },
      ],
    },
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  await harness.fixture.whenStable();
  const el = harness.routeNativeElement as HTMLElement;
  const settle = () => harness.fixture.whenStable();
  /** Opens the list of the first or the second person. */
  const offered = async (at: number) => {
    const select = el.querySelectorAll('sfl-select')[at];
    select.querySelector('input')!.click();
    await settle();
    return [...select.querySelectorAll<HTMLElement>('[role="option"]')];
  };
  return {
    el,
    compare,
    settle,
    query: () =>
      TestBed.inject(Router).parseUrl(TestBed.inject(Router).url).queryParams,
    press: async (name: string) => {
      [...el.querySelectorAll('button')]
        .find(b => text(b).includes(name))!
        .click();
      await settle();
    },
    tiles: (key: string) =>
      [...el.querySelectorAll(`[data-record="${key}"] .value`)].map(text),
    names: () =>
      [...el.querySelectorAll<HTMLInputElement>('sfl-select input')].map(
        i => i.value,
      ),
    offered,
    choose: async (at: number, name: string) => {
      (await offered(at)).find(o => text(o) === name)!.click();
      await settle();
    },
  };
}

describe('ComparePeoplePageComponent: two players (S10.59)', () => {
  afterEach(() => localStorage.removeItem(RATING_SYSTEM_KEY));

  it('shows real games together and against each other, nothing made up', async () => {
    const { el, compare, tiles } = await open(
      '/compare?a=wolf&b=anna&season=26-27',
    );
    expect(FEATURES.FF_PUBLIC_COMPARE_TOGETHER.dummy).toBe(false);
    expect(el.querySelector('[data-dummy]')).toBeNull();
    expect(compare).toHaveBeenCalledExactlyOnceWith('wolf', 'anna', '2027');
    expect(tiles('against')).toEqual(['7', '4', '1', '2']);
    expect(tiles('together')).toEqual(['5', '3', '0', '2']);
    const row = el.querySelector('[data-last] li');
    expect(text(row)).toContain('S26/27 · Game 4 26 December 2026');
    expect(text(row)).toMatch(/3 : 1\s?WOLF won/);
    expect(row?.querySelector('a')?.getAttribute('href')).toBe(
      '/games/details/2027/4',
    );
  });

  it('the positional system has its own meetings', async () => {
    localStorage.setItem(RATING_SYSTEM_KEY, 'Positional');
    const { tiles } = await open();
    expect(tiles('against')).toEqual(['1', '1', '0', '0']);
  });

  it('a link opens the same two people and season; the choice goes to the address', async () => {
    const page = await open('/compare?a=lynx&b=wolf&season=all');
    expect(page.names()).toEqual(['LYNX', 'WOLF']);
    expect(page.compare).toHaveBeenLastCalledWith('lynx', 'wolf', 'all');

    await page.press('Swap');
    expect(page.query()).toEqual({ a: 'wolf', b: 'lynx', season: 'all' });

    await page.choose(0, 'ANNA');
    expect(page.query()).toMatchObject({ a: 'anna', b: 'lynx' });

    await page.press('S26/27');
    expect(page.query()['season']).toBe('26-27');
    expect(page.names()).toEqual(['ANNA', 'LYNX']);
  });

  it('an empty address gets what the page shows, so it can be copied', async () => {
    const { query } = await open();
    expect(query()).toEqual({ a: 'anna', b: 'wolf', season: '26-27' });
  });

  it('choosing the other person changes their places', async () => {
    const { choose, query } = await open('/compare?a=anna&b=wolf');
    await choose(0, 'WOLF');
    expect(query()).toMatchObject({ a: 'wolf', b: 'anna' });
  });

  it('says that a person of the link has no games in the season', async () => {
    const { el, names } = await open('/compare?a=old&b=anna&season=26-27');
    expect(names()).toEqual(['WOLF', 'ANNA']);
    expect(text(el.querySelector('p[role="status"]'))).toContain(
      'OLD: no games in S26/27',
    );
  });

  it('a failed request is an error with a retry', async () => {
    const compare = vi
      .fn<Compare>(() => of(ANSWER))
      .mockReturnValueOnce(throwError(() => new Error('down')));
    const { el, press, tiles } = await open('/compare', { compare });
    expect(el.querySelector('sfl-state[data-kind="error"]')).not.toBeNull();
    await press('Try again');
    expect(tiles('against')).toEqual(['7', '4', '1', '2']);
  });

  it('one player alone has nobody to be compared with', async () => {
    const { el, compare } = await open('/compare', { players: [PLAYERS[0]] });
    expect(text(el)).toContain('Two players are needed');
    expect(compare).not.toHaveBeenCalled();
  });

  it('with the flag off there is no request, no block and no captains', async () => {
    const { el, compare } = await open('/compare?mode=captains', {
      off: ['FF_PUBLIC_COMPARE_TOGETHER'],
    });
    expect(compare).not.toHaveBeenCalled();
    expect(el.querySelector('[data-record]')).toBeNull();
    expect(text(el)).not.toContain('Captains');
    expect(text(el.querySelector('caption'))).toBe('Numbers of two players');
  });
});

describe('ComparePeoplePageComponent: two captains (S10.59)', () => {
  it('offers only captains of the season and compares their results and meetings', async () => {
    const { el, press, names, query, tiles, offered } = await open();
    await press('Captains');
    expect(query()['mode']).toBe('captains');
    expect(names()).toEqual(['LYNX', 'WOLF']);
    expect((await offered(0)).map(text)).toEqual(['LYNX', 'WOLF']);
    const rows = [...el.querySelectorAll('table tr')].map(text);
    expect(rows[1]).toBe('1 Games as captain 2, better');
    expect(rows[2]).toContain('100%, better Win rate');
    expect(tiles('against')).toEqual(['2', '1', '1', '0']);
    expect(el.querySelector('[data-record="together"]')).toBeNull();
    expect(el.querySelector('[data-last]')).toBeNull();

    await press('Players');
    expect(query()['mode']).toBeUndefined();
    expect(names()).toEqual(['ANNA', 'WOLF']);
  });

  it('a season without two captains says so', async () => {
    const { el } = await open('/compare?mode=captains', {
      players: [PLAYERS[0], PLAYERS[1]],
    });
    expect(text(el)).toContain('Two captains are needed');
  });
});

describe('ComparePeoplePageComponent: the board and the bars (S10.194)', () => {
  const rows = (el: HTMLElement) =>
    [...el.querySelectorAll('tbody tr')].map(text);

  it('shows both people with their form and the outcome in words', async () => {
    const { el } = await open('/compare?a=anna&b=wolf');
    const board = el.querySelector('sfl-compare-board')!;
    expect([...board.querySelectorAll('h2')].map(text)).toEqual([
      'ANNA',
      'WOLF',
    ]);
    expect(board.querySelectorAll('sfl-form-dots')).toHaveLength(2);
    expect(text(board.querySelector('[data-summary]'))).toBe(
      'ANNA leads by 2 points, level on goals. ANNA has 2 games, WOLF has 2 games: too early to judge.',
    );
  });

  it('bars are on one scale; the better number and equal numbers are words', async () => {
    const { el } = await open('/compare?a=anna&b=wolf');
    expect(rows(el)[0]).toMatch(/^9, better Points .*7$/);
    expect(
      [...el.querySelectorAll<HTMLElement>('tbody tr:first-child .bar')].map(
        b => b.style.width,
      ),
    ).toEqual(['100%', '78%']);
    expect(rows(el)[1]).toContain('level');
    expect(text(el.querySelector('[data-record="against"]'))).toMatch(
      /ANNA wins.*WOLF wins/,
    );
    expect(el.querySelectorAll('tbody th[scope="row"]')).toHaveLength(7);
  });

  it('captains: no summary until the answer comes, then the win rate and the meetings', async () => {
    const answer = new Subject<typeof ANSWER>();
    const { el, settle } = await open('/compare?mode=captains', {
      compare: vi.fn<Compare>(() => answer),
    });
    expect(el.querySelector('[data-summary]')).toBeNull();
    answer.next(ANSWER);
    await settle();
    expect(text(el.querySelector('[data-summary]'))).toContain(
      'WOLF wins more often as captain: 100% against 50%. WOLF leads 1–0',
    );
  });

  it('with the flag off the page is as before', async () => {
    const { el, press, query } = await open('/compare?a=anna&b=wolf', {
      off: ['FF_PUBLIC_COMPARE_BARS'],
    });
    expect(el.querySelector('sfl-compare-board, sfl-compare-bars')).toBeNull();
    expect(el.querySelectorAll('sfl-player-header')).toHaveLength(2);
    expect(rows(el)[0]).toMatch(/^9 Points .*7$/);
    expect(text(el)).toContain('The leader of each row is in accent');
    await press('Swap');
    expect(query()).toMatchObject({ a: 'wolf', b: 'anna' });
  });
});

describe('ComparePeoplePageComponent: the radar and the link (S10.223)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.removeItem(RATING_SYSTEM_KEY);
  });
  const radar = (el: HTMLElement) =>
    el.querySelector('sfl-radar svg')?.getAttribute('aria-label');

  it('draws the style of both, names whose line is whose', async () => {
    const { el } = await open('/compare?a=anna&b=wolf');
    expect(radar(el)).toBe(
      'Style of play: ANNA: Goals 100%, MVP 20%; WOLF: Goals 40%, MVP 60%',
    );
    expect(
      [...el.querySelectorAll('[data-radar-legend] li')].map(text),
    ).toEqual(['ANNA', 'WOLF']);
  });

  it('follows the scoring system', async () => {
    localStorage.setItem(RATING_SYSTEM_KEY, 'Positional');
    const { el } = await open('/compare?a=anna&b=wolf');
    expect(radar(el)).toContain('ANNA: Goals 90%');
  });

  it('is not there for captains, with the flag off, or without the numbers of one', async () => {
    const captains = await open('/compare?mode=captains');
    expect(radar(captains.el)).toBeUndefined();
    TestBed.resetTestingModule();
    const off = await open('/compare', { off: ['FF_PUBLIC_COMPARE_RADAR'] });
    expect(radar(off.el)).toBeUndefined();
    TestBed.resetTestingModule();
    const one = await open('/compare', {
      compare: vi.fn<Compare>(() =>
        of({
          ancient: { ...COMPARISON, style: { a: style(1, 1), b: [] } },
          positional: null,
        }),
      ),
    });
    expect(radar(one.el)).toBeUndefined();
  });

  it('copies the address and says so, until another choice', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const { el, press } = await open('/compare?a=anna&b=wolf');
    const said = () => text(el.querySelector('[data-copied]'));
    expect(said()).toBe('');
    await press('Copy link');
    expect(writeText).toHaveBeenCalledExactlyOnceWith(location.href);
    expect(said()).toBe('Copied');
    await press('Swap');
    expect(said()).toBe('');
  });

  it('says what to do when the browser does not let it be copied', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) },
    });
    const { el, press } = await open('/compare?a=anna&b=wolf');
    await press('Copy link');
    expect(text(el.querySelector('[data-copied]'))).toContain('address bar');
  });
});

describe('ComparePeoplePageComponent in Russian (S10.212)', () => {
  afterEach(() => showLanguage('en'));

  it('the choice of captains works by its key, the address stays the same', async () => {
    showLanguage('ru');
    await loadTexts('ru');
    const { el, press, query } = await open(
      '/compare?a=wolf&b=lynx&season=all',
    );
    await press('Капитаны');
    expect(query()['mode']).toBe('captains');
    expect(query()['season']).toBe('all');
    expect(text(el)).toContain('Забито за матч');
    expect(text(el.querySelector('caption'))).toBe('Результаты двух капитанов');
  });
});
