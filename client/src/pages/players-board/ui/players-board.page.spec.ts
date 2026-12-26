import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { METRICS } from '@shared/config/metric-catalog';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayersBoardPageComponent } from './players-board.page';

const season = {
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
  ancientRatingSystem: { plusMinus: 3, lastResult: 1, totalPoints: 10 },
  positionalRatingSystem: { plusMinus: 3, lastResult: 1, totalPoints: 14 },
};

const range = vi.fn();
const service = { provide: PlayersService, useValue: { range } };

/** The numbers of the season with other points. */
const withPoints = (points: number, positional = points) => ({
  ...season,
  ancientRatingSystem: { ...season.ancientRatingSystem, totalPoints: points },
  positionalRatingSystem: {
    ...season.positionalRatingSystem,
    totalPoints: positional,
  },
});

beforeEach(() => {
  range.mockReset();
  range.mockReturnValue(of({ previous: null, players: [] }));
});

describe('PlayersBoardPageComponent: every metric is explained (S10.109)', () => {
  it('every column of a metric has the hint of the catalog; LR is Balance', () => {
    const store = {
      loading: signal(false),
      playersEntities: signal([
        {
          id: 'p1',
          displayName: 'Anna',
          metadata: { bySeason: { '2026': season }, byCareer: season },
        },
      ]),
    };
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    // The page provides its own store: the test replaces it there
    TestBed.overrideComponent(PlayersBoardPageComponent, {
      set: {
        providers: [service, { provide: PlayersStatsStore, useValue: store }],
      },
    });
    const fixture = TestBed.createComponent(PlayersBoardPageComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const heads = [...el.querySelectorAll('thead th[sflsortkey]')];
    expect(heads.length).toBeGreaterThan(5);
    for (const th of heads) {
      const label = th.querySelector('button.sort')?.textContent?.trim() ?? '';
      if (label === 'Player') continue;
      expect(
        th.querySelector('sfl-metric-hint'),
        th.outerHTML.slice(0, 300),
      ).not.toBeNull();
    }
    const names = heads
      .map(th =>
        th.querySelector('sfl-metric-hint button')?.getAttribute('aria-label'),
      )
      .filter(Boolean);
    const known = Object.values(METRICS).map(m => `About ${m.name}`);
    for (const n of names) expect(known).toContain(n);
    expect(el.textContent).toContain('Balance');
    expect(
      heads.map(th => th.querySelector('button.sort')?.textContent?.trim()),
    ).toContain('Balance');
    expect(
      heads.map(th => th.querySelector('button.sort')?.textContent?.trim()),
    ).not.toContain('LR');
  });

  function render(players: unknown[]) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.overrideComponent(PlayersBoardPageComponent, {
      set: {
        providers: [
          service,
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
    const fixture = TestBed.createComponent(PlayersBoardPageComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows no surname, whoever looks: neither in a hint nor as a nickname (S10.95)', () => {
    const forStaff = (id: string, nickname: string) => ({
      id,
      displayName: `${id} P.`,
      wholeName: `${id} Petrov`,
      user: { name: id, surname: 'Petrov', nickname },
      metadata: { bySeason: { '2026': season }, byCareer: season },
    });
    const { el } = render([
      forStaff('Ivan', 'Vanya'),
      forStaff('Oleg', 'Петров'),
    ]);

    expect(el.textContent).toContain('Ivan P.');
    expect(el.textContent).toContain('Vanya');
    expect(el.innerHTML).not.toMatch(/Petrov|Петров/);
    expect(el.querySelector('sfl-person-name')).toBeNull();
  });

  it('a search without a result offers to clear it (S10.167)', () => {
    const { fixture, el } = render([
      {
        id: 'p1',
        displayName: 'Anna',
        metadata: { bySeason: { '2026': season }, byCareer: season },
      },
    ]);
    const input = el.querySelector<HTMLInputElement>('#q')!;
    input.value = 'nobody';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const state = el.querySelector('sfl-state')!;
    expect(state.textContent).toContain('No players match');
    state.querySelector('button')!.click();
    fixture.detectChanges();
    expect(el.querySelector('sfl-state')).toBeNull();
    expect(el.querySelector('table')?.textContent).toContain('Anna');
  });

  it('no games at all: what will be here and when (S10.167)', () => {
    const { el } = render([]);
    const state = el.querySelector('sfl-state');
    expect(state?.textContent).toContain('No players yet');
    expect(state?.textContent).toContain('The next Saturday is');
  });

  describe('the shift of the place since the previous game (S10.57)', () => {
    const person = (
      id: string,
      displayName: string,
      now: object,
      before: object | null,
    ) => ({
      id,
      displayName,
      metadata: {
        bySeason: { '2027': now, '2026': season },
        byCareer: now,
        byRange: now,
        byPrevious: before,
      },
    });
    // Ancient: Boris passed Anna. Positional: nobody moved. Cleo came to the last game only
    const people = [
      person('a', 'Anna', withPoints(10, 12), withPoints(9, 11)),
      person('b', 'Boris', withPoints(11, 5), withPoints(6, 4)),
      person('c', 'Cleo', withPoints(1, 1), null),
    ];
    const marks = (el: HTMLElement) =>
      [...el.querySelectorAll('tbody tr')].map(tr => [
        tr.querySelector('sfl-player-chip')?.textContent?.trim(),
        tr.querySelector('td sfl-place-shift')?.textContent?.trim(),
      ]);
    const choose = (el: HTMLElement, label: string) =>
      [...el.querySelectorAll('button')]
        .find(b => b.textContent?.trim() === label)!
        .click();

    it('every row has the arrow and the number of the chosen system', () => {
      range.mockReturnValue(of({ previous: '2027-4', players: people }));
      const { fixture, el } = render(people);
      choose(el, 'Ancient');
      fixture.detectChanges();
      expect(marks(el).map(m => m[1])).toEqual(['▲1', '▼1', 'NEW']);
      choose(el, 'Positional');
      fixture.detectChanges();
      expect(marks(el).map(m => m[1])).toEqual(['–', '–', 'NEW']);
    });

    it('the search and the cards keep the shift', () => {
      range.mockReturnValue(of({ previous: '2027-4', players: people }));
      const { fixture, el } = render(people);
      choose(el, 'Ancient');
      const input = el.querySelector<HTMLInputElement>('#q')!;
      input.value = 'boris';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(marks(el).map(m => m[1])).toEqual(['▲1']);
      choose(el, 'Cards');
      fixture.detectChanges();
      expect(
        el.querySelector('sfl-rating-card sfl-place-shift')?.textContent,
      ).toContain('▲1');
    });

    it('the season is asked whole, all time without ends', () => {
      const { fixture, el } = render(people);
      expect(range.mock.calls.at(-1)![0]).toEqual({
        from: '2027-1',
        to: '2027-53',
      });
      choose(el, 'All time');
      fixture.detectChanges();
      expect(range.mock.calls.at(-1)![0]).toEqual({});
    });

    it('one game in the season: no marks', () => {
      range.mockReturnValue(of({ previous: null, players: people }));
      const { el } = render(people);
      expect(marks(el).every(m => m[1] === '')).toBe(true);
    });

    it('the table stays when the shifts are not available', () => {
      range.mockReturnValue(throwError(() => new Error('down')));
      const { el } = render(people);
      expect(marks(el).length).toBe(3);
      expect(marks(el).every(m => m[1] === '')).toBe(true);
    });
  });
});
