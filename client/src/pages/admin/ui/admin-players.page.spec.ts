import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SeasonStore } from '@entities/game';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { of, Subject } from 'rxjs';
import { MIN_LOADING_MS } from '@shared/ui/kit';
import { describe, expect, it, vi } from 'vitest';
import { AdminPlayersPageComponent } from './admin-players.page';

const season = {
  totalGames: 6,
  totalGoals: 4,
  totalAssists: 3,
  totalMvp: 2,
  ancientRatingSystem: { totalPoints: 51 },
  positionalRatingSystem: { totalPoints: 47 },
};
const players = [
  {
    id: 'a',
    displayName: 'Ivan Petrov',
    shortName: 'I. Petrov',
    number: 14,
    note: 'The tall one',
    user: { name: 'Ivan', surname: 'Petrov', nickname: 'Twin' },
    metadata: { bySeason: { '2027': season } },
  },
  {
    id: 'b',
    displayName: 'Newbie',
    user: { name: 'Olga', nickname: 'Newbie' },
    metadata: {},
  },
];

function setup() {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  TestBed.overrideComponent(AdminPlayersPageComponent, {
    set: {
      providers: [
        { provide: PlayersService, useValue: { find: () => of(players) } },
        PlayersStatsStore,
      ],
    },
  });
  TestBed.inject(SeasonStore).select(2027);
  const fixture = TestBed.createComponent(AdminPlayersPageComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('AdminPlayersPageComponent (S10.106)', () => {
  it('shows the person, the note and the numbers of the season of the menu', () => {
    const { el } = setup();

    const row = el.querySelector('tr[data-id="a"]')!;
    expect(row.textContent).toContain('Ivan Petrov');
    expect(row.textContent).toMatch(/Twin\s+· The tall one/);
    const cells = [...row.querySelectorAll('td.r')].map(c =>
      c.textContent?.trim(),
    );
    expect(cells).toEqual(['6', '4', '3', '2', expect.any(String)]);
  });

  it('a player without games in the season has a dash, not zeros', () => {
    const { el } = setup();

    const cells = [...el.querySelectorAll('tr[data-id="b"] td.r')].map(c =>
      c.textContent?.trim(),
    );
    expect(cells).toEqual(['–', '', '', '', '']);
  });

  it('no buttons in the rows: a row opens the card of the player', () => {
    const { el, fixture } = setup();
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);

    expect(el.querySelectorAll('tbody button').length).toBe(0);
    expect(el.querySelector('tr[data-id="a"] a')?.getAttribute('href')).toBe(
      '/admin/players/a',
    );
    (el.querySelector('tr[data-id="b"]') as HTMLElement).click();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/admin/players', 'b']);
  });

  it('Add player is a link to its page; the search finds a name too', () => {
    const { el, fixture } = setup();

    const add = [...el.querySelectorAll('a')].find(
      a => a.textContent?.trim() === 'Add player',
    );
    expect(add?.getAttribute('href')).toBe('/admin/players/new');

    const search = el.querySelector(
      'input[aria-label^="Search"]',
    ) as HTMLInputElement;
    search.value = 'olga';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.querySelectorAll('tbody tr[data-id]').length).toBe(1);
    expect(el.querySelector('tr[data-id="b"]')).not.toBeNull();
  });

  it('another season asks the players again and the table waits with a loading state, a second at least', () => {
    vi.useFakeTimers();
    const answer = new Subject<unknown[]>();
    const find = vi.fn(() => of(players));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.overrideComponent(AdminPlayersPageComponent, {
      set: {
        providers: [
          { provide: PlayersService, useValue: { find } },
          PlayersStatsStore,
        ],
      },
    });
    const seasons = TestBed.inject(SeasonStore);
    seasons.select(2027);
    const fixture = TestBed.createComponent(AdminPlayersPageComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(find).toHaveBeenCalledTimes(1);

    find.mockReturnValue(answer as never);
    seasons.select(2026);
    TestBed.tick();
    fixture.detectChanges();
    expect(find).toHaveBeenCalledTimes(2);
    expect(el.querySelector('sfl-state[kind="loading"]')).not.toBeNull();

    answer.next(players);
    TestBed.tick();
    fixture.detectChanges();
    // A quick answer does not jerk the page: the skeleton stays its second
    expect(el.querySelector('sfl-state[kind="loading"]')).not.toBeNull();
    vi.advanceTimersByTime(MIN_LOADING_MS);
    fixture.detectChanges();
    expect(el.querySelector('sfl-state[kind="loading"]')).toBeNull();
    vi.useRealTimers();
  });
});
