import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PlayersService } from '@entities/player';
import { FEATURE_FLAGS, FEATURES } from '@shared/config/feature-flags';
import { METRIC_TEXTS } from '@shared/i18n/metrics';
import { PreferencesStore } from '@shared/store/preferences.store';
import { MIN_LOADING_MS } from '@shared/ui/kit';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayersBoardPageComponent } from './players-board.page';

const numbers = (points: number, positional = points) => ({
  totalGames: 3,
  totalWonGames: 2,
  totalDraws: 0,
  totalLostGames: 1,
  totalGoals: 4,
  totalGoalsByFoot: 2,
  totalGoalsByHead: 2,
  totalGoalsByPenalty: 0,
  totalGoalsByOwn: 0,
  totalAssists: 1,
  totalMvp: 1,
  totalPlayedAsCaptain: 0,
  totalPlayedAsFirstDraft: 0,
  totalPlayedAsSecondDraft: 0,
  gamesIds: ['a', 'b', 'c'],
  gamesResults: [1, -1, 1],
  gamesMaxWinStreak: 1,
  captainedGamesIds: [],
  ancientRatingSystem: { plusMinus: 3, lastResult: 1, totalPoints: points },
  positionalRatingSystem: {
    plusMinus: 3,
    lastResult: 1,
    totalPoints: positional,
  },
});

const person = (
  id: string,
  displayName: string,
  now: object,
  before: object | null = null,
  active = true,
) => ({
  id,
  displayName,
  active,
  mainRole: null,
  metadata: { byRange: now, byPrevious: before },
});

const answer = (players: unknown[], previous: string | null = null) => ({
  from: null,
  to: null,
  previous,
  games: 9,
  drafts: 0,
  positionalGames: 9,
  rounds: [
    { season: 2025, number: 4, date: '2025-01-04T10:00:00Z' },
    { season: 2027, number: 1, date: '2026-12-05T10:00:00Z' },
    { season: 2027, number: 2, date: '2026-12-12T10:00:00Z' },
  ],
  players,
});

describe('PlayersBoardPageComponent', () => {
  const range = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-25T12:00:00Z') });
    range.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'players', component: PlayersBoardPageComponent },
          { path: 'players/:id', children: [] },
        ]),
      ],
    });
    TestBed.overrideComponent(PlayersBoardPageComponent, {
      set: { providers: [{ provide: PlayersService, useValue: { range } }] },
    });
  });
  afterEach(() => vi.useRealTimers());

  /** The table and the cards of S10.187 stay behind the flag of the look with people. */
  const former = () =>
    TestBed.overrideProvider(FEATURE_FLAGS, {
      useValue: {
        ...FEATURES,
        FF_PUBLIC_PLAYERS_PEOPLE: {
          ...FEATURES.FF_PUBLIC_PLAYERS_PEOPLE,
          enabled: false,
        },
      },
    });

  /** A quick answer keeps the skeleton its second (steadyLoading). */
  async function settle(h: RouterTestingHarness) {
    await vi.advanceTimersByTimeAsync(0);
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(MIN_LOADING_MS);
    h.detectChanges();
  }

  async function open(
    players: unknown[],
    url = '/players',
    previous?: string,
    people = false,
  ) {
    if (!people) former();
    if (players.length || !range.getMockImplementation())
      range.mockReturnValue(of(answer(players, previous ?? null)));
    const h = await RouterTestingHarness.create();
    await h.navigateByUrl(url);
    await settle(h);
    const el = h.routeNativeElement!;
    return {
      h,
      el,
      choose: async (label: string) => {
        [...el.querySelectorAll('button')]
          .find(b => b.textContent?.replace(/\s+/g, ' ').trim() === label)!
          .click();
        await settle(h);
      },
      names: () =>
        [...el.querySelectorAll('tbody sfl-player-chip .name')].map(c =>
          c.textContent?.trim(),
        ),
      type: async (text: string) => {
        const input = el.querySelector<HTMLInputElement>('#q')!;
        input.value = text;
        input.dispatchEvent(new Event('input'));
        await settle(h);
      },
    };
  }

  const anna = person('a', 'Anna', numbers(10));

  it('every column of a metric has the hint of the catalog; LR is Balance (S10.109)', async () => {
    const { el } = await open([anna]);
    const heads = [...el.querySelectorAll('thead th[sflsortkey]')];
    expect(heads.length).toBeGreaterThan(5);
    const labels = heads.map(th =>
      th.querySelector('button.sort')?.textContent?.trim(),
    );
    const known = Object.values(METRIC_TEXTS()).map(m => `About ${m.name}`);
    heads.forEach((th, i) => {
      if (labels[i] === 'Player') return;
      const hint = th.querySelector('sfl-metric-hint button');
      expect(known, labels[i]).toContain(hint?.getAttribute('aria-label'));
    });
    expect(labels).toContain('Balance');
    expect(labels).not.toContain('LR');
  });

  describe('a season or the whole career (S10.187)', () => {
    it('opens with the season of today, and one request brings everything', async () => {
      const { el } = await open([anna]);
      expect(range).toHaveBeenCalledTimes(1);
      expect(range).toHaveBeenCalledWith({ from: '2027-1', to: '2027-53' });
      expect(el.textContent).toContain('1 player · 9 games · S26/27');
    });

    it('Career asks for every game, the choice stays in the address', async () => {
      const { el, choose } = await open([anna]);
      await choose('Career');
      expect(range.mock.calls.at(-1)![0]).toEqual({});
      expect(TestBed.inject(Router).url).toBe('/players?scope=career');
      expect(el.querySelector('#players-season')).toBeNull();
      expect(el.textContent).toContain('all time');
      await choose('Season');
      expect(TestBed.inject(Router).url).toBe('/players');
    });

    it('the list has only the seasons with games, a link opens one of them', async () => {
      const { h, el } = await open([anna], '/players?season=24-25');
      expect(range).toHaveBeenCalledWith({ from: '2025-1', to: '2025-53' });
      const select = el.querySelector<HTMLSelectElement>('#players-season')!;
      expect([...select.options].map(o => o.textContent?.trim())).toEqual([
        'S26/27',
        'S24/25',
      ]);
      expect(select.selectedOptions[0].textContent?.trim()).toBe('S24/25');
      select.value = '2027';
      select.dispatchEvent(new Event('change'));
      await settle(h);
      expect(range.mock.calls.at(-1)![0]).toEqual({
        from: '2027-1',
        to: '2027-53',
      });
    });

    it('opens as the person asked in the preferences', async () => {
      former();
      vi.spyOn(TestBed.inject(PreferencesStore), 'current').mockReturnValue({
        season: 'career',
        view: 'cards',
        // The numbers per game are of the Statistics page only
        values: 'game',
      });
      const { el } = await open([anna], '/players', undefined, true);
      expect(range).toHaveBeenLastCalledWith({});
      expect(el.querySelector('sfl-rating-card .value')?.textContent).toBe(
        '10',
      );
    });
  });

  it('the name of a player is a link to the page of the player (S10.187)', async () => {
    const { el, choose } = await open([anna]);
    const link = () => el.querySelector<HTMLAnchorElement>('sfl-player-chip a');
    expect(link()?.getAttribute('href')).toBe('/players/a');
    await choose('Cards');
    expect(link()?.getAttribute('href')).toBe('/players/a');
  });

  describe('Active only (S10.187)', () => {
    const people = [
      person('o', 'Oldman', numbers(20), null, false),
      person('a', 'Anna', numbers(10)),
    ];
    const box = (el: HTMLElement) =>
      el.querySelector<HTMLInputElement>('.k-check input')!;

    it('hides who has not played lately and counts the places among the rest', async () => {
      const { h, el, names } = await open(people);
      expect(box(el).checked).toBe(true);
      expect(names()).toEqual(['Anna']);
      expect(el.querySelector('tbody td.place')?.textContent?.trim()).toBe('1');
      box(el).click();
      await settle(h);
      expect(names()).toEqual(['Oldman', 'Anna']);
      expect(TestBed.inject(Router).url).toBe('/players?active=0');
    });

    it('a season of players who all left offers to show everyone', async () => {
      const { choose, el, names } = await open([people[0]]);
      expect(el.querySelector('sfl-state')?.textContent).toContain(
        'No players match',
      );
      await choose('Show everyone');
      expect(names()).toEqual(['Oldman']);
    });
  });

  it('shows no hidden surname, whoever looks: neither in a hint nor as a nickname (S10.95, S10.168)', async () => {
    const forStaff = (id: string, nickname: string) => ({
      ...person(id, `${id} P.`, numbers(10)),
      wholeName: `${id} Petrov`,
      user: { name: id, surname: 'Petrov', surnameHidden: true, nickname },
    });
    const { el, choose } = await open([
      forStaff('Ivan', 'Vanya'),
      forStaff('Oleg', 'Петров'),
    ]);

    for (const look of ['Cards', 'Table']) {
      await choose(look);
      expect(el.textContent, look).toContain('Ivan P.');
      expect(el.innerHTML, look).not.toMatch(/Petrov|Петров/);
      for (const name of el.querySelectorAll('sfl-person-name')) {
        name.dispatchEvent(new Event('pointerenter'));
      }
      TestBed.tick();
      expect(document.body.innerHTML, look).not.toMatch(/Petrov|Петров/);
    }
    expect(el.textContent).toContain('Vanya');
  });

  it('the cards of people show no hidden surname either (S10.198)', async () => {
    const { el } = await open(
      [
        {
          ...person('p1', 'Oleg P.', numbers(10)),
          wholeName: 'Oleg Petrov',
          user: {
            name: 'Oleg',
            surname: 'Petrov',
            surnameHidden: true,
            nickname: 'Петров',
          },
        },
      ],
      '/players',
      undefined,
      true,
    );
    expect(el.querySelector('sfl-players-people')?.textContent).toContain(
      'Oleg P.',
    );
    expect(el.innerHTML).not.toMatch(/Petrov|Петров/);
  });

  it('a search without a result offers to clear it (S10.167)', async () => {
    const { el, type, choose, names } = await open([anna]);
    await type('nobody');
    expect(el.querySelector('sfl-state')?.textContent).toContain(
      'No players match',
    );
    await choose('Show everyone');
    expect(names()).toEqual(['Anna']);
  });

  it('no games at all: what will be here and when (S10.167)', async () => {
    const { el } = await open([]);
    const state = el.querySelector('sfl-state');
    expect(state?.textContent).toContain('No players yet');
    expect(state?.textContent).toContain('The next Saturday is');
  });

  it('a failed answer says so and asks again', async () => {
    range.mockReturnValue(throwError(() => new Error('down')));
    const { el, choose, names } = await open([]);
    expect(el.querySelector('sfl-state')?.textContent).toContain(
      'Players are not available',
    );
    range.mockReturnValue(of(answer([anna])));
    await choose('Try again');
    expect(names()).toEqual(['Anna']);
  });

  describe('the shift of the place since the previous game (S10.57)', () => {
    // Ancient: Boris passed Anna. Positional: nobody moved. Cleo came to the last game only
    const people = [
      person('a', 'Anna', numbers(10, 12), numbers(9, 11)),
      person('b', 'Boris', numbers(11, 5), numbers(6, 4)),
      person('c', 'Cleo', numbers(1, 1)),
    ];
    const marks = (el: HTMLElement) =>
      [...el.querySelectorAll('td sfl-place-shift')].map(m =>
        m.textContent?.trim(),
      );

    it('every row has the arrow and the number of the chosen system', async () => {
      const { el, choose } = await open(people, '/players', '2027-4');
      await choose('Ancient');
      expect(marks(el)).toEqual(['▲1', '▼1', 'NEW']);
      await choose('Positional');
      expect(marks(el)).toEqual(['–', '–', 'NEW']);
    });

    it('the search and the cards keep the shift', async () => {
      const { el, choose, type } = await open(people, '/players', '2027-4');
      await choose('Ancient');
      await type('boris');
      expect(marks(el)).toEqual(['▲1']);
      await choose('Cards');
      expect(
        el.querySelector('sfl-rating-card sfl-place-shift')?.textContent,
      ).toContain('▲1');
    });

    it('one game in the season: no marks', async () => {
      const { el } = await open(people);
      expect(marks(el)).toEqual(['', '', '']);
    });
  });

  describe('people by position (S10.198)', () => {
    const people = [
      { ...person('a', 'Anna', numbers(10)), position: 'FWD', number: 9 },
      { ...person('b', 'Boris', numbers(3)), position: 'GK' },
      person('c', 'Clara', numbers(1), null, false),
    ];
    const show = (url = '/players') => open(people, url, undefined, true);
    const cards = (el: HTMLElement) =>
      [...el.querySelectorAll('sfl-players-people li')].map(li =>
        li.querySelector('.name')?.textContent?.trim(),
      );
    const heads = (el: HTMLElement) =>
      [...el.querySelectorAll('sfl-players-people h2')].map(h => h.textContent);

    it('a card has the person and opens the page; no table, no points', async () => {
      const { el } = await show();
      expect(heads(el)).toEqual(['Forwards', 'Goalkeepers']);
      expect(cards(el)).toEqual(['Anna', 'Boris']);
      const card = el.querySelector('sfl-players-people a')!;
      expect(card.getAttribute('href')).toBe('/players/a');
      expect(card.textContent).toContain('№ 9');
      expect(el.querySelector('table')).toBeNull();
      expect(el.querySelector('a[href^="/stats"]')).not.toBeNull();
      expect(el.querySelector('sfl-system-switch')).toBeNull();
    });

    it('the position and the captains live in the address with the season', async () => {
      const { el } = await show('/players?scope=career&role=GK&active=0');
      expect(range).toHaveBeenLastCalledWith({});
      expect(cards(el)).toEqual(['Boris']);
      const select = el.querySelector<HTMLSelectElement>('select.position')!;
      select.value = 'None';
      select.dispatchEvent(new Event('change'));
      await vi.advanceTimersByTimeAsync(0);
      expect(TestBed.inject(Router).url).toBe(
        '/players?scope=career&active=0&role=None',
      );
    });

    it('nobody fits: Show everyone clears every filter', async () => {
      const { el, choose } = await show('/players?role=DEF&captains=1');
      expect(el.textContent).toContain('No players match');
      await choose('Show everyone');
      expect(cards(el)).toEqual(['Anna', 'Boris', 'Clara']);
    });

    it('a section of many opens by a press, a search shows all at once', async () => {
      const many = Array.from({ length: 8 }, (_, i) => ({
        ...person(`p${i}`, `Player ${i}`, numbers(1)),
        position: 'MID',
      }));
      const { el, choose, type } = await open(
        many,
        '/players',
        undefined,
        true,
      );
      expect(cards(el)).toHaveLength(6);
      await type('player');
      expect(cards(el)).toHaveLength(8);
      await type('');
      await choose('All 8 midfielders');
      expect(cards(el)).toHaveLength(8);
    });
  });
});
