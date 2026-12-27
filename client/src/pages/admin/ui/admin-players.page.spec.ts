import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SeasonStore } from '@entities/game';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { of, Subject, throwError } from 'rxjs';
import { MIN_LOADING_MS } from '@shared/ui/kit';
import { describe, expect, it, vi } from 'vitest';
import { AdminPlayersPageComponent } from './admin-players.page';

const season = {
  totalGames: 6,
  totalGoals: 4,
  totalAssists: 3,
  totalMvp: 2,
  captainedGamesIds: ['g1', 'g2'],
  ancientRatingSystem: { totalPoints: 51 },
  positionalRatingSystem: { totalPoints: 47 },
};
const range = vi.fn(() => of({ players: [{ id: 'a', active: true }] }));
const players = [
  {
    id: 'a',
    displayName: 'Ivan P.',
    wholeName: 'Ivan Petrov',
    position: 'DEF',
    number: 14,
    note: 'The tall one',
    user: { name: 'Ivan', surname: 'Petrov', nickname: 'Twin' },
    metadata: { bySeason: { '2027': season } },
  },
  {
    id: 'b',
    displayName: 'Newbie',
    wholeName: 'Newbie',
    newcomer: true,
    user: { name: 'Olga', nickname: 'Newbie', nicknameHidden: true },
    metadata: {},
  },
  {
    id: 'c',
    displayName: 'Max G.',
    wholeName: 'Max Gone',
    newcomer: true,
    user: { name: 'Max', surname: 'Gone', archived: true },
    metadata: {},
  },
];

function setup() {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  TestBed.overrideComponent(AdminPlayersPageComponent, {
    set: {
      providers: [
        {
          provide: PlayersService,
          useValue: { find: () => of(players), range },
        },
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

  it('the nickname has the hint with the whole name (S10.95)', () => {
    const { el, fixture } = setup();
    const nickname = el.querySelector(
      'tr[data-id="a"] .ap-sub sfl-person-name',
    )!;
    expect(nickname.textContent?.trim()).toBe('Twin');
    expect(nickname.querySelector('.has-tip')).not.toBeNull();

    nickname.dispatchEvent(new Event('pointerenter'));
    fixture.detectChanges();
    expect(
      nickname
        .querySelector('[role=tooltip]')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
    ).toBe('Ivan «Twin» Petrov');
  });

  it('says what the person hid on the site and leaves only such players (S10.218)', () => {
    const { el, fixture } = setup();
    const hidden = (id: string) =>
      el.querySelector(`tr[data-id="${id}"] [data-cell=hidden]`)?.textContent;
    expect(hidden('b')?.trim()).toBe('Nickname hidden');
    expect(hidden('a')).toBeUndefined();

    [...el.querySelectorAll<HTMLButtonElement>('button')]
      .find(b => b.textContent?.trim() === 'Hidden names')!
      .click();
    fixture.detectChanges();
    expect(
      [...el.querySelectorAll('tr[data-id]')].map(r =>
        r.getAttribute('data-id'),
      ),
    ).toEqual(['b']);
  });

  it('a player without games in the season has a dash, not zeros', () => {
    const { el } = setup();

    const cells = [...el.querySelectorAll('tr[data-id="b"] td.r')].map(c =>
      c.textContent?.trim(),
    );
    expect(cells).toEqual(['–', '', '', '', '']);
  });

  it('a row says the position, the captain, the account and the status (S10.184)', () => {
    const { el } = setup();
    const cell = (id: string, name: string) =>
      el
        .querySelector(`tr[data-id="${id}"] [data-cell="${name}"]`)
        ?.textContent?.replace(/\s+/g, ' ')
        .trim();

    expect(cell('a', 'position')).toContain('Defender');
    expect(cell('a', 'captain')).toContain('2');
    expect(cell('a', 'status')).toBe('Active');
    expect(cell('b', 'status')).toBe('Rare');
    expect(cell('b', 'account')).toBe('None');
    expect(cell('c', 'status')).toBe('In the archive');
  });

  it('New stands at a newcomer, not at a closed account (S10.46)', () => {
    const { el } = setup();
    const badge = (id: string) =>
      el.querySelector(`tr[data-id="${id}"] .ap-who sfl-badge`)?.textContent;

    expect(badge('b')?.trim()).toBe('New');
    expect(badge('a')).toBeUndefined();
    expect(badge('c')).toBeUndefined();
  });

  it('the views narrow the table and the number of players is said (S10.184)', () => {
    const { el, fixture } = setup();
    const shown = () =>
      [...el.querySelectorAll('tbody tr[data-id]')].map(r =>
        r.getAttribute('data-id'),
      );
    const view = (name: string) => {
      [...el.querySelectorAll<HTMLElement>('[role=radio]')]
        .find(b => b.textContent?.trim() === name)!
        .click();
      fixture.detectChanges();
    };

    expect(shown()).toHaveLength(3);
    view('Captains');
    expect(shown()).toEqual(['a']);
    expect(el.querySelector('[role=status]')?.textContent).toContain('1 of 3');
    view('Archive');
    expect(shown()).toEqual(['c']);
    view('Active');
    expect(shown()).toEqual(['a']);
    view('All');
    expect(shown()).toHaveLength(3);
  });

  it('without the answer about who played lately nobody is called rare (S10.184)', () => {
    range.mockReturnValueOnce(throwError(() => new Error('down')));
    const { el, fixture } = setup();

    expect(el.textContent).not.toContain('Rare');
    [...el.querySelectorAll<HTMLElement>('[role=radio]')]
      .find(b => b.textContent?.trim() === 'Active')!
      .click();
    fixture.detectChanges();
    expect(el.textContent).toContain('It is not known who played lately');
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
          { provide: PlayersService, useValue: { find, range } },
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
