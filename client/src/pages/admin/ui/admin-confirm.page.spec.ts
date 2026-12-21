import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, provideRouter } from '@angular/router';
import { GameService, GamesStore, SeasonStore } from '@entities/game';
import { PlayersStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of } from 'rxjs';
import { Subject } from 'rxjs';
import { MIN_LOADING_MS } from '@shared/ui/kit';
import { describe, expect, it, vi } from 'vitest';
import { AdminConfirmPageComponent } from './admin-games.page';

const game = (over: Record<string, unknown>) => ({
  id: 'g1',
  number: 7,
  season: 2026,
  status: 'draft',
  playedAt: new Date(2026, 10, 14),
  metadata: { scoreFirstDraft: 4, scoreSecondDraft: 2 },
  teams: [{ id: 't1' }, { id: 't2' }],
  statistics: [
    {
      playerId: 'a',
      teamId: 't1',
      isCaptain: true,
      position: 'GK',
      isMVP: true,
    },
    {
      playerId: 'b',
      teamId: 't2',
      isCaptain: true,
      position: 'DEF',
      isMVP: false,
    },
  ],
  confirmations: [],
  ...over,
});

function setup(
  games: unknown[],
  roles = ['ADMIN'],
  view: 'review' | 'todo' | 'mine' | 'all' | undefined = 'review',
) {
  const service = {
    confirm: vi.fn(() => of({})),
    unconfirm: vi.fn(() => of({})),
    revoke: vi.fn(() => of({})),
    find: vi.fn(() => of(games)),
  };
  const store = {
    loading: signal(false),
    gamesEntities: signal(games),
    initGamesStore: vi.fn(),
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      {
        provide: AuthService,
        useValue: authStub(roles, { email: 'a@b.c' }),
      },
    ],
  });
  TestBed.overrideComponent(AdminConfirmPageComponent, {
    set: {
      providers: [
        { provide: GameService, useValue: service },
        { provide: GamesStore, useValue: store },
        { provide: PlayersStore, useValue: { playersEntities: signal([]) } },
      ],
    },
  });
  const fixture = TestBed.createComponent(AdminConfirmPageComponent);
  // The route binds `view` from its data and `show` from the query, as the router does
  fixture.componentRef.setInput(
    'view',
    view === 'all' ? 'all' : view && 'review',
  );
  fixture.componentRef.setInput(
    'show',
    view === 'mine' ? 'mine' : view === 'todo' ? 'confirm' : undefined,
  );
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = (label: string) =>
    [...el.querySelectorAll('button')].find(b =>
      b.textContent?.includes(label),
    ) as HTMLButtonElement | undefined;
  return { fixture, el, service, store, button };
}

/** My confirmation, the signed-in person is `me`. */
const mine = { accountId: 'me', at: 'x' };

describe('AdminConfirmPageComponent (S10.35)', () => {
  it('a draft shows its score, the confirmations and a button to confirm', () => {
    const { el, button } = setup([
      game({ confirmations: [{ accountId: 'other', at: 'x' }] }),
    ]);

    expect(el.textContent).toContain('Game 7');
    expect(el.textContent).toContain('4 : 2');
    expect(el.textContent).toMatch(/1 of 2\s*confirmations/);
    expect(button('Confirm: the game is correct')).toBeTruthy();
    expect(button('Take my confirmation back')).toBeUndefined();
  });

  it('confirming calls the server and reloads the season', () => {
    const { fixture, service, store, button } = setup([game({})]);

    button('Confirm: the game is correct')!.click();
    fixture.detectChanges();

    expect(service.confirm).toHaveBeenCalledWith('g1');
    expect(store.initGamesStore).toHaveBeenCalled();
  });

  it('my own confirmation can be taken back, and cannot be given twice', () => {
    const { fixture, service, button } = setup(
      [game({ confirmations: [{ accountId: 'me', at: 'x' }] })],
      ['ADMIN'],
      'review',
    );

    expect(button('Confirm: the game is correct')).toBeUndefined();
    button('Take my confirmation back')!.click();
    fixture.detectChanges();

    expect(service.unconfirm).toHaveBeenCalledWith('g1');
  });

  it('two people who both filled the game do not publish it alone: the second one is told why', () => {
    const { el, button } = setup([
      game({
        confirmations: [{ accountId: 'other', at: 'x' }],
        editors: ['other', 'me'],
      }),
    ]);

    expect(button('Confirm: the game is correct')).toBeUndefined();
    expect(el.textContent).toContain(
      'You both filled this game: someone who did not fill it confirms it.',
    );
  });

  it('the one who filled the game confirms it first; one who did not fill it is the second', () => {
    const first = setup([game({ editors: ['me'] })]);
    expect(first.button('Confirm: the game is correct')).toBeTruthy();

    const second = setup([
      game({
        confirmations: [{ accountId: 'other', at: 'x' }],
        editors: ['other'],
      }),
    ]);
    expect(second.button('Confirm: the game is correct')).toBeTruthy();
  });

  it('an admin edits a draft in the wizard; a moderator reviews it on the game page', () => {
    const link = (el: HTMLElement, text: string) =>
      [...el.querySelectorAll('a')].find(a => a.textContent?.trim() === text);

    const admin = setup([game({})]);
    expect(link(admin.el, 'Edit')?.getAttribute('href')).toBe(
      '/admin/wizard/2026/7',
    );
    expect(link(admin.el, 'Review')).toBeUndefined();

    const moderator = setup([game({})], ['MODERATOR']);
    expect(link(moderator.el, 'Review')?.getAttribute('href')).toBe(
      '/games/2026/7',
    );
    expect(link(moderator.el, 'Edit')).toBeUndefined();
  });

  it('a moderator reviews a game of an admin: it waits in "To confirm" and his confirmation publishes it', () => {
    const byAdmin = game({
      createdBy: 'admin',
      editors: ['admin'],
      confirmations: [{ accountId: 'admin', at: 'x' }],
    });
    const { el, fixture, service, button } = setup(
      [byAdmin],
      ['MODERATOR'],
      'todo',
    );

    expect(el.textContent).toContain('Game 7');
    button('Confirm: the game is correct')!.click();
    fixture.detectChanges();
    expect(service.confirm).toHaveBeenCalledWith('g1');
  });

  it('the newest game by the date of the season is on top, whatever the number or the time it was created', () => {
    const { el } = setup([
      game({ id: 'a', number: 9, playedAt: new Date(2026, 11, 5) }),
      game({ id: 'b', number: 3, playedAt: new Date(2026, 11, 19) }),
      game({ id: 'c', number: 12, playedAt: new Date(2026, 10, 14) }),
    ]);
    const titles = [...el.querySelectorAll('sfl-card')].map(
      c => /Game (\d+) ·/.exec(c.textContent!)?.[1],
    );
    expect(titles).toEqual(['3', '9', '12']);
  });

  it('my confirmed game is marked done; a game waiting for my confirmation runs its border', () => {
    const games = [
      game({ id: 'g1', confirmations: [{ accountId: 'me', at: 'x' }] }),
      game({ id: 'g2', number: 6 }),
      game({ id: 'g3', number: 5, statistics: [] }),
    ];
    const cardIn = (el: HTMLElement, n: number) =>
      [...el.querySelectorAll('sfl-card .card')].find(c =>
        c.textContent?.includes(`Game ${n} ·`),
      )!;
    const mine = setup(games, ['ADMIN'], 'review').el;
    expect(cardIn(mine, 7).classList).toContain('done');
    expect(cardIn(mine, 7).textContent).toContain(
      'You confirmed it · waits for a second person',
    );

    const { el } = setup(games);
    const card = (n: number) => cardIn(el, n);
    expect(card(6).classList).toContain('attention');
    // Not ready to confirm: nothing calls for it
    expect(card(5).classList).not.toContain('attention');
    expect(card(5).classList).not.toContain('done');
  });

  it('Games on review: all the drafts, mine (created by me) and to confirm (by somebody else, not confirmed by me)', () => {
    const games = [
      game({ id: 'g1', number: 7, createdBy: 'ann' }),
      game({ id: 'g2', number: 6, createdBy: 'me' }),
      game({
        id: 'g3',
        number: 5,
        createdBy: 'ann',
        confirmations: [{ accountId: 'me', at: 'x' }],
      }),
      game({ id: 'g4', number: 4, createdBy: 'me', status: 'published' }),
      game({ id: 'g5', number: 3, status: 'new', statistics: [] }),
    ];
    const titles = (el: HTMLElement) =>
      [...el.querySelectorAll('sfl-card h2')].map(h => h.textContent!.trim());
    const view = (v: 'review' | 'mine' | 'todo') => setup(games, ['ADMIN'], v);

    const all = view('review');
    expect(all.el.querySelector('h1')?.textContent).toContain(
      'Games on review',
    );
    const options = (el: HTMLElement) =>
      [...el.querySelectorAll('sfl-segmented button')].map(b =>
        b.textContent?.trim(),
      );
    expect(options(all.el)).toEqual(['All 3', 'My pending 1', 'To confirm 1']);
    expect(
      all.el
        .querySelector('sfl-segmented button[aria-checked="true"]')
        ?.textContent?.trim(),
    ).toBe('All 3');
    expect(titles(all.el).map(t => t.match(/Game \d+/)![0])).toEqual([
      'Game 7',
      'Game 6',
      'Game 5',
    ]);

    const mine = view('mine');
    expect(mine.el.querySelector('h1')?.textContent).toContain(
      'Games on review',
    );
    expect(
      mine.el
        .querySelector('sfl-segmented button[aria-checked="true"]')
        ?.textContent?.trim(),
    ).toBe('My pending 1');
    expect(titles(mine.el)).toEqual([expect.stringContaining('Game 6')]);

    const todo = view('todo');
    expect(
      todo.el
        .querySelector('sfl-segmented button[aria-checked="true"]')
        ?.textContent?.trim(),
    ).toBe('To confirm 1');
    expect(titles(todo.el)).toEqual([expect.stringContaining('Game 7')]);
  });

  it('a click on a filter opens it in the address; an unknown filter is All; All games has no filter', () => {
    const games = [game({ id: 'g1', number: 7, createdBy: 'ann' })];
    const { fixture, el } = setup(games, ['ADMIN'], 'review');
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const button = (label: string) =>
      [...el.querySelectorAll('sfl-segmented button')].find(b =>
        b.textContent?.includes(label),
      ) as HTMLButtonElement;

    button('To confirm').click();
    expect(navigate).toHaveBeenCalledWith([], {
      queryParams: { show: 'confirm' },
      queryParamsHandling: 'merge',
    });
    button('All').click();
    expect(navigate).toHaveBeenLastCalledWith([], {
      queryParams: { show: null },
      queryParamsHandling: 'merge',
    });

    fixture.componentRef.setInput('show', 'nonsense');
    fixture.detectChanges();
    expect(
      el
        .querySelector('sfl-segmented button[aria-checked="true"]')
        ?.textContent?.trim(),
    ).toBe('All 1');

    expect(
      setup(games, ['ADMIN'], 'all').el.querySelector('sfl-segmented'),
    ).toBeNull();
  });

  it('a draft says who created it: me, somebody else, or nothing when unknown', () => {
    const games = [
      game({ id: 'g1', number: 7, createdBy: 'me' }),
      game({ id: 'g2', number: 6, createdBy: 'ann' }),
      game({ id: 'g3', number: 5 }),
    ];
    const { el } = setup(games, ['ADMIN'], 'review');
    const by = [...el.querySelectorAll('sfl-card')].map(c =>
      c.querySelector('.pub-by')?.textContent?.trim(),
    );
    expect(by).toEqual([
      'Created by you',
      'Created by another person',
      undefined,
    ]);
  });

  it('"Season games" shows the season as a ribbon of Saturdays; a picked one opens its game', () => {
    const games = [
      game({ id: 'g1', number: 7, playedAt: new Date(2026, 0, 17) }),
      game({
        id: 'g2',
        number: 6,
        playedAt: new Date(2026, 0, 10),
        status: 'published',
        metadata: { scoreFirstDraft: 2, scoreSecondDraft: 1 },
        confirmations: [
          { accountId: 'ann', name: 'Ann', at: 'x' },
          { accountId: 'bob', name: 'Bob', at: 'y' },
        ],
      }),
      game({
        id: 'g3',
        number: 5,
        playedAt: new Date(2026, 0, 3),
        status: 'new',
        statistics: [],
      }),
    ];
    const { fixture, el, service, button } = setup(games, ['ADMIN'], 'all');
    TestBed.inject(SeasonStore).select(2026);
    TestBed.tick();
    fixture.detectChanges();

    expect(el.querySelector('h1')?.textContent).toContain('Season games');
    expect(service.find).toHaveBeenLastCalledWith({ season: 2026 });
    const cell = (n: number) =>
      el.querySelectorAll('sfl-season-ribbon .cell')[n - 1]!;
    expect(cell(7).classList).toContain('confirm');
    expect(cell(5).classList).toContain('new');
    expect(cell(6).classList).toContain('played');
    // No card until a Saturday is picked
    expect(el.querySelector('sfl-card')).toBeNull();

    (cell(6) as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      [...el.querySelectorAll('sfl-card .slot.filled')].map(x =>
        x.textContent!.trim(),
      ),
    ).toEqual(['Ann', 'Bob']);
    expect(el.querySelector('sfl-card .pub')?.textContent).toContain(
      'Published · counts in the ratings',
    );
    expect(button('Revoke publication')).toBeTruthy();

    (cell(8) as HTMLButtonElement).click();
    fixture.detectChanges();
    const fill = [...el.querySelectorAll('a')].find(
      a => a.textContent?.trim() === 'Fill this week',
    );
    expect(fill?.getAttribute('href')).toBe('/admin/wizard?date=2026-01-24');
  });

  it('in the ribbon a draft that fails the checklist is still being filled', () => {
    const { fixture, el } = setup(
      [
        game({
          id: 'g1',
          number: 5,
          playedAt: new Date(2026, 0, 3),
          statistics: [],
        }),
      ],
      ['ADMIN'],
      'all',
    );
    TestBed.inject(SeasonStore).select(2026);
    TestBed.tick();
    fixture.detectChanges();
    const cell = el.querySelectorAll('sfl-season-ribbon .cell')[4]!;
    expect(cell.classList).toContain('new');
    expect(cell.getAttribute('aria-label')).toContain('not finished');
  });

  it('the publication strip names who confirmed it, me as "you", and the free place', () => {
    const { el } = setup(
      [
        game({
          confirmations: [{ accountId: 'me', name: 'Admin', at: 'x' }],
        }),
      ],
      ['ADMIN'],
      'review',
    );
    const slots = [...el.querySelectorAll('.slot')].map(x =>
      x.textContent!.trim(),
    );
    expect(slots).toEqual(['you', 'waiting']);
    expect(el.querySelector('.pub')?.getAttribute('aria-label')).toBe(
      'Publication: 1 of 2 confirmations',
    );
  });

  it('a revoke asks for a reason and sends it trimmed; the button waits for the reason', () => {
    const { fixture, el, service, button } = setup(
      [game({ status: 'published', confirmations: [mine] })],
      ['ADMIN'],
      'all',
    );
    // A published game is opened from the ribbon of All games
    (
      fixture.componentInstance as unknown as {
        picked: { set(n: number): void };
      }
    ).picked.set(7);
    fixture.detectChanges();

    button('Revoke publication')!.click();
    fixture.detectChanges();
    expect(
      (
        el.querySelector(
          'sfl-card form button[type="submit"]',
        ) as HTMLButtonElement
      ).disabled,
    ).toBe(true);

    const reason = el.querySelector('textarea') as HTMLTextAreaElement;
    reason.value = '  The score was wrong ';
    reason.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    // The reason alone is not enough: the number of the game is typed too
    expect(
      (
        el.querySelector(
          'sfl-card form button[type="submit"]',
        ) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    const typed = el.querySelector(
      'input[inputmode="numeric"]',
    ) as HTMLInputElement;
    typed.value = '7';
    typed.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (el.querySelector('sfl-card form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    fixture.detectChanges();

    expect(service.revoke).toHaveBeenCalledWith('g1', 'The score was wrong');
  });

  it('a moderator confirms and revokes but has no Edit; the revoked reason is shown on the draft', () => {
    const { el } = setup(
      [
        game({
          id: 'g2',
          number: 8,
          revoked: { reason: 'Wrong score', at: 'x' },
        }),
      ],
      ['MODERATOR'],
    );
    expect(el.textContent).toContain('Revoked: Wrong score');

    const published = setup(
      [game({ status: 'published', confirmations: [mine] })],
      ['MODERATOR'],
      'all',
    );
    (
      published.fixture.componentInstance as unknown as {
        picked: { set(n: number): void };
      }
    ).picked.set(7);
    published.fixture.detectChanges();
    expect(published.el.textContent).toContain('Published');
    expect(published.button('Revoke publication')).toBeDefined();
    expect(published.el.querySelector('a[href^="/admin/wizard"]')).toBeNull();
  });

  it('the checklist shows what is missing and holds the confirm button back', () => {
    const { el, button } = setup([
      game({
        statistics: [
          {
            playerId: 'a',
            teamId: 't1',
            isCaptain: true,
            position: null,
            isMVP: false,
          },
          {
            playerId: 'b',
            teamId: 't2',
            isCaptain: false,
            position: 'DEF',
            isMVP: false,
          },
        ],
      }),
    ]);

    const items = [
      ...el.querySelectorAll('[aria-label="Checklist before confirming"] li'),
    ].map(li => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(items).toContain('✗ Each team has exactly one captain not done');
    expect(items).toContain('✗ Every player has a position not done');
    expect(items).toContain('✓ The to-do list is done done');
    expect(items.some(i => i?.includes('MVP'))).toBe(false);
    expect(items).toContain('✓ Both teams are in the game done');
    expect(button('Confirm: the game is correct')!.disabled).toBe(true);
  });

  it('says there is nothing to review now and where to go; a route without data is "Games on review"', () => {
    // The router binds a missing route data as undefined
    const { el } = setup([], ['ADMIN'], undefined);
    expect(el.querySelector('h1')?.textContent).toContain('Games on review');
    expect(el.textContent).toContain('No games on review');
    const links = [...el.querySelectorAll('sfl-state a, .k-state a, a')].map(
      a => a.getAttribute('href'),
    );
    expect(links).toContain('/admin/games');
    expect(links).toContain('/admin/wizard');
  });

  it('"Season games": another season is asked again and waits with a loading state (slow networks)', () => {
    vi.useFakeTimers();
    const answer = new Subject<unknown[]>();
    const { fixture, el, service } = setup([], ['ADMIN'], 'all');
    service.find.mockReturnValue(answer as never);
    TestBed.inject(SeasonStore).select(2025);
    TestBed.tick();
    fixture.detectChanges();

    expect(service.find).toHaveBeenLastCalledWith({ season: 2025 });
    expect(el.querySelector('sfl-state[kind="loading"]')).not.toBeNull();
    expect(el.querySelector('sfl-season-ribbon')).toBeNull();

    answer.next([]);
    TestBed.tick();
    fixture.detectChanges();
    expect(el.querySelector('sfl-season-ribbon')).toBeNull();
    vi.advanceTimersByTime(MIN_LOADING_MS);
    fixture.detectChanges();
    expect(el.querySelector('sfl-season-ribbon')).not.toBeNull();
    vi.useRealTimers();
  });

  it('"Season games": every game of the season in a table with its status, a status filter and Edit (S10.102)', () => {
    const games = [
      game({ id: 'g1', number: 7, status: 'published' }),
      game({ id: 'g2', number: 6, status: 'draft' }),
      game({ id: 'g3', number: 5, status: 'skipped' }),
    ];
    const { fixture, el } = setup(games, ['ADMIN'], 'all');
    const table = () => el.querySelector('[data-season-table]')!;
    const statuses = () =>
      [...table().querySelectorAll('tbody tr')].map(r =>
        r.getAttribute('data-status'),
      );
    expect(statuses()).toEqual(['published', 'draft', 'skipped']);
    // Edit for every game but a skipped Saturday
    expect(
      [...table().querySelectorAll('a[aria-label^="Edit game"]')].map(a =>
        a.getAttribute('href'),
      ),
    ).toEqual(['/admin/wizard/2026/7', '/admin/wizard/2026/6']);

    const field = table().querySelector(
      '[aria-label="Filter column"]',
    ) as HTMLSelectElement;
    field.value = 'status';
    field.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const value = table().querySelector(
      'select[aria-label="Filter value"]',
    ) as HTMLSelectElement;
    expect([...value.options].map(o => o.value)).toEqual([
      '',
      'New',
      'Draft',
      'Published',
      'Skipped',
    ]);
    value.value = 'Draft';
    value.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    (
      table().querySelector(
        'form[role="search"] button[type="submit"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(statuses()).toEqual(['draft']);
  });

  it('"Season games": no Edit without the right to edit games', () => {
    const { el } = setup(
      [game({ id: 'g1', number: 7, status: 'published' })],
      ['MODERATOR'],
      'all',
    );
    expect(
      el.querySelector('[data-season-table] a[aria-label^="Edit game"]'),
    ).toBeNull();
  });
});
