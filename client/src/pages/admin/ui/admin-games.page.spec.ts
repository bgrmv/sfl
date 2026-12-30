import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, provideRouter } from '@angular/router';
import {
  GameService,
  GamesStore,
  MissingGamesStore,
  SeasonStore,
} from '@entities/game';
import { PlayersStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { FEATURE_FLAGS } from '@shared/config/feature-flags';
import { MIN_LOADING_MS } from '@shared/ui/kit';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AdminGamesPageComponent } from './admin-games.page';

const game = (over: Record<string, unknown>) => ({
  id: 'g1',
  number: 7,
  season: 2026,
  status: 'draft',
  halfTimeAfter: 0,
  playedAt: new Date(2026, 10, 14),
  metadata: { scoreFirstDraft: 4, scoreSecondDraft: 2 },
  teams: [{ id: 't1' }, { id: 't2' }],
  statistics: [
    { playerId: 'a', teamId: 't1', isCaptain: true, position: 'GK' },
    { playerId: 'b', teamId: 't2', isCaptain: true, position: 'DEF' },
  ],
  confirmations: [],
  ...over,
});

interface Options {
  roles?: string[];
  view?: string;
  show?: string;
  missing?: number[];
  loading?: boolean;
  /** The list with "Need work" first (S10.197); off is the former table. */
  work?: boolean;
  season?: number;
  /** The friendly games of the season: the store has the league only (S10.228). */
  friendly?: unknown[];
}

function setup(games: unknown[], options: Options = {}) {
  const { roles = ['ADMIN'], view, show, missing = [] } = options;
  const service = {
    confirm: vi.fn(() => of({})),
    unconfirm: vi.fn(() => of({})),
    revoke: vi.fn(() => of({})),
    patchTodo: vi.fn(() => of({})),
    find: vi.fn(() => of(options.friendly ?? [])),
  };
  const store = {
    loading: signal(options.loading ?? false),
    gamesEntities: signal(games),
    initGamesStore: vi.fn(),
  };
  const missingStore = {
    loaded: signal(!options.loading),
    loading: signal(false),
    seasons: signal([{ season: options.season ?? 2026, numbers: missing }]),
  };
  TestBed.resetTestingModule();
  const flags = TestBed.inject(FEATURE_FLAGS);
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: FEATURE_FLAGS,
        useValue: {
          ...flags,
          FF_ADMIN_GAMES_QUEUE: {
            ...flags.FF_ADMIN_GAMES_QUEUE,
            enabled: options.work ?? false,
          },
        },
      },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: AuthService, useValue: authStub(roles) },
      { provide: GameService, useValue: service },
      { provide: GamesStore, useValue: store },
      { provide: MissingGamesStore, useValue: missingStore },
    ],
  });
  TestBed.overrideComponent(AdminGamesPageComponent, {
    set: {
      providers: [
        { provide: PlayersStore, useValue: { playersEntities: signal([]) } },
      ],
    },
  });
  TestBed.inject(SeasonStore).select(options.season ?? 2026);
  const fixture = TestBed.createComponent(AdminGamesPageComponent);
  // The router binds `view` and `show` from the query, as it does
  fixture.componentRef.setInput('view', view);
  fixture.componentRef.setInput('show', show);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = (label: string) =>
    [...el.querySelectorAll('button')].find(b =>
      b.textContent?.includes(label),
    ) as HTMLButtonElement | undefined;
  const link = (label: string) =>
    [...el.querySelectorAll('a')].find(a => a.textContent?.trim() === label);
  const checked = (group: string) =>
    el
      .querySelector(
        `sfl-segmented[label="${group}"] button[aria-checked="true"]`,
      )
      ?.textContent?.trim();
  return { fixture, el, service, store, button, link, checked };
}

const mine = { accountId: 'me', at: 'x' };

describe('AdminGamesPageComponent: one page, three views (S10.120)', () => {
  it('is called Games; the views are a table, a calendar and cards, each with its icon', () => {
    const { el, checked } = setup([game({})]);
    expect(el.querySelector('h1')?.textContent).toContain('Games');
    const views = [
      ...el.querySelectorAll('sfl-segmented[label="View"] button'),
    ];
    expect(views.map(b => b.textContent?.trim())).toEqual([
      'Table',
      'Calendar',
      'Cards',
    ]);
    expect(views.every(b => b.querySelector('sfl-icon'))).toBe(true);
    expect(checked('View')).toBe('Table');
  });

  it('a click on a view or a filter puts it in the address; the defaults leave it', () => {
    const { el } = setup([game({})]);
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    const click = (group: string, text: string) =>
      (
        [...el.querySelectorAll(`sfl-segmented[label="${group}"] button`)].find(
          b => b.textContent?.includes(text),
        ) as HTMLButtonElement
      ).click();

    click('View', 'Cards');
    expect(navigate).toHaveBeenLastCalledWith([], {
      queryParams: { view: 'cards' },
      queryParamsHandling: 'merge',
    });
    click('View', 'Table');
    expect(navigate).toHaveBeenLastCalledWith([], {
      queryParams: { view: null },
      queryParamsHandling: 'merge',
    });
    click('Show', 'To confirm');
    expect(navigate).toHaveBeenLastCalledWith([], {
      queryParams: { show: 'confirm' },
      queryParamsHandling: 'merge',
    });
    click('Show', 'All');
    expect(navigate).toHaveBeenLastCalledWith([], {
      queryParams: { show: null },
      queryParamsHandling: 'merge',
    });
  });

  it('the filters count the games in every view, the missing Saturdays too', () => {
    const games = [
      game({ id: 'g1', number: 7, createdBy: 'ann', status: 'review' }),
      game({ id: 'g2', number: 6, createdBy: 'me' }),
      game({ id: 'g3', number: 5, status: 'published' }),
    ];
    for (const view of [undefined, 'cards']) {
      const { el } = setup(games, { view, missing: [4] });
      expect(
        [...el.querySelectorAll('sfl-segmented[label="Show"] button')].map(b =>
          b.textContent?.trim(),
        ),
      ).toEqual([
        'All 4',
        'On review 2',
        'My pending 1',
        'To confirm 1',
        'Published 1',
        'Missing 1',
      ]);
      expect(el.querySelector('sfl-filter-bar')).not.toBeNull();
    }
    // The calendar is the whole season: no filter
    const calendar = setup(games, { view: 'calendar' });
    expect(calendar.el.querySelector('sfl-segmented[label="Show"]')).toBeNull();
    expect(calendar.el.querySelector('sfl-filter-bar')).toBeNull();
  });

  it('an unknown view is the table, an unknown filter is All; Missing is hidden without its right', () => {
    const { checked } = setup([game({})], { view: 'x', show: 'nonsense' });
    expect(checked('View')).toBe('Table');
    expect(checked('Show')).toBe('All 1');

    const moderator = setup([game({})], {
      roles: ['MODERATOR'],
      missing: [3],
    });
    expect(moderator.el.textContent).not.toContain('Missing 1');
  });

  it('every view has a skeleton of its own shape while the season loads', () => {
    vi.useFakeTimers();
    const table = setup([], { loading: true });
    expect(
      table.el.querySelector('sfl-state[kind="loading"] table'),
    ).not.toBeNull();
    const calendar = setup([], { loading: true, view: 'calendar' });
    expect(
      calendar.el.querySelector('sfl-state[kind="loading"] .sk-grid'),
    ).not.toBeNull();
    const cards = setup([], { loading: true, view: 'cards' });
    expect(
      cards.el.querySelector('sfl-state[kind="loading"] .sk-cards'),
    ).not.toBeNull();
    vi.advanceTimersByTime(MIN_LOADING_MS);
    vi.useRealTimers();
  });
});

describe('the table', () => {
  const rows = (el: HTMLElement) => [
    ...el.querySelectorAll('[data-season-table] tbody tr'),
  ];

  it('lists the games and the missing Saturdays by number, each with the state of the ribbon', () => {
    const { el } = setup(
      [
        game({ id: 'g1', number: 7, status: 'published' }),
        game({ id: 'g2', number: 5 }),
        game({ id: 'g3', number: 6, status: 'skipped' }),
      ],
      { missing: [4] },
    );
    expect(rows(el).map(r => r.getAttribute('data-mark'))).toEqual([
      'missed',
      'confirm',
      'skipped',
      'played',
    ]);
    expect(
      rows(el).every(r => r.querySelector('sfl-ribbon-mark .sw svg, .sw')),
    ).toBe(true);
    // The legend over the table names the states it has
    const legend = el.querySelector('sfl-ribbon-legend')!.textContent!;
    expect(legend).toContain('Your turn');
    expect(legend).toContain('No record');
    expect(legend).not.toContain('Planned');
  });

  it('Review, Edit and Confirm in the row, each of its own colour', () => {
    const { el } = setup([game({ id: 'g1', number: 7 })]);
    const row = rows(el)[0];
    const review = row.querySelector('a[aria-label="Review game 7"]')!;
    const edit = row.querySelector('a[aria-label="Edit game 7"]')!;
    const confirm = row.querySelector(
      'button[aria-label^="Confirm game 7"]',
    ) as HTMLButtonElement;
    expect(review.getAttribute('href')).toBe('/games/details/2026/7');
    expect(edit.getAttribute('href')).toBe('/admin/wizard/2026/7');
    expect(review.classList).toContain('k-btn--ghost');
    expect(edit.classList).toContain('k-btn--secondary');
    expect(confirm.className).not.toMatch(/k-btn--(ghost|secondary|danger)/);
    expect(confirm.disabled).toBe(false);
  });

  it('Confirm saves at once and holds the row while it saves', () => {
    const { fixture, el, service, store } = setup([
      game({ id: 'g1', version: 3 }),
    ]);
    (
      rows(el)[0].querySelector(
        'button[aria-label^="Confirm game 7"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(service.confirm).toHaveBeenCalledWith('g1', 3);
    expect(store.initGamesStore).toHaveBeenCalledWith({ season: 2026 });
  });

  it('Confirm waits for the checklist and is not given twice', () => {
    const { el } = setup([
      game({ id: 'g1', number: 7, statistics: [] }),
      game({ id: 'g2', number: 6, confirmations: [mine] }),
    ]);
    const confirm = (n: number) =>
      el.querySelector(
        `button[aria-label^="Confirm game ${n}"]`,
      ) as HTMLButtonElement;
    expect(confirm(7).disabled).toBe(true);
    expect(confirm(6).disabled).toBe(true);
    expect(confirm(6).getAttribute('aria-label')).toContain('You confirmed it');
  });

  it('a moderator confirms but has no Edit; a missing Saturday is filled from its row', () => {
    const moderator = setup([game({})], { roles: ['MODERATOR'] });
    expect(moderator.el.querySelector('a[aria-label^="Edit game"]')).toBeNull();
    // He opens it in the wizard to check it, read only (S10.157)
    expect(
      moderator.el
        .querySelector('a[aria-label="Check game 7"]')
        ?.getAttribute('href'),
    ).toBe('/admin/wizard/2026/7');
    expect(
      moderator.el.querySelector('button[aria-label^="Confirm game 7"]'),
    ).not.toBeNull();

    const admin = setup([], { missing: [3] });
    expect(
      admin.el
        .querySelector('a[aria-label="Fill game 3"]')
        ?.getAttribute('href'),
    ).toMatch(/^\/admin\/wizard\?date=\d{4}-\d{2}-\d{2}$/);
  });

  it('the filter of the status and the sort by the column header', () => {
    const { fixture, el } = setup(
      [
        game({ id: 'g1', number: 7, status: 'published' }),
        game({ id: 'g2', number: 6 }),
      ],
      { show: 'published' },
    );
    expect(rows(el).map(r => r.getAttribute('data-status'))).toEqual([
      'published',
    ]);
    fixture.componentRef.setInput('show', undefined);
    fixture.detectChanges();
    const head = [...el.querySelectorAll('th')].find(th =>
      th.textContent?.includes('Game'),
    )!;
    (head.querySelector('button') ?? head).dispatchEvent(new Event('click'));
    fixture.detectChanges();
    expect(rows(el).map(r => r.getAttribute('data-status'))).toEqual([
      'published',
      'draft',
    ]);
  });
});

describe('the cards', () => {
  const titles = (el: HTMLElement) =>
    [...el.querySelectorAll('sfl-card h2, article.missing h2')].map(
      h => /Game (\d+)/.exec(h.textContent!)?.[1],
    );

  it('in order of the season, the missing Saturdays in their place as dashed cards', () => {
    const { el } = setup(
      [game({ id: 'a', number: 9 }), game({ id: 'b', number: 3 })],
      { view: 'cards', missing: [5] },
    );
    expect(titles(el)).toEqual(['3', '5', '9']);
    const fill = el.querySelector('article.missing a')!;
    expect(fill.textContent?.trim()).toBe('Fill this week');
    expect(fill.getAttribute('href')).toMatch(/^\/admin\/wizard\?date=/);
  });

  it('the link to the game opens its page (S10.120)', () => {
    const { el } = setup([game({ id: 'g1', number: 7 })], { view: 'cards' });
    const links = [...el.querySelectorAll('a')].map(a =>
      a.getAttribute('href'),
    );
    expect(links).toContain('/games/details/2026/7');
  });

  it('a game on review shows its score, the confirmations and a button to confirm', () => {
    const { el, button } = setup(
      [
        game({
          status: 'review',
          createdBy: 'other',
          confirmations: [{ accountId: 'other', at: 'x' }],
        }),
      ],
      { view: 'cards' },
    );
    expect(el.textContent).toContain('4 : 2');
    expect(el.textContent).toMatch(/1 of 2\s*confirmations/);
    expect(button('Confirm: the game is correct')).toBeTruthy();
    expect(el.querySelector('sfl-card sfl-ribbon-mark')).not.toBeNull();
  });

  it('my own confirmation can be taken back, and cannot be given twice', () => {
    const { fixture, service, button } = setup(
      [game({ confirmations: [mine] })],
      { view: 'cards' },
    );
    expect(button('Confirm: the game is correct')).toBeUndefined();
    button('Take my confirmation back')!.click();
    fixture.detectChanges();
    expect(service.unconfirm).toHaveBeenCalledWith('g1');
  });

  it('the creator sends his draft to review; a draft of somebody else waits for its creator (S10.142)', () => {
    const own = setup([game({ createdBy: 'me' })], { view: 'cards' });
    expect(own.button('Confirm and send to review')!.disabled).toBe(false);
    expect(own.el.textContent).toContain(
      'Your confirmation sends it to review',
    );

    const other = setup([game({ createdBy: 'ann' })], { view: 'cards' });
    expect(other.button('Confirm and send to review')!.disabled).toBe(true);
    expect(other.el.textContent).toContain(
      'Waits for its creator to confirm it and send it to review',
    );
  });

  it('My pending and To confirm', () => {
    const games = [
      game({ id: 'g1', number: 7, createdBy: 'ann', status: 'review' }),
      game({ id: 'g2', number: 6, createdBy: 'me' }),
    ];
    expect(titles(setup(games, { view: 'cards', show: 'mine' }).el)).toEqual([
      '6',
    ]);
    expect(titles(setup(games, { view: 'cards', show: 'confirm' }).el)).toEqual(
      ['7'],
    );
  });

  it('a draft says who created it: me, somebody else, or nothing when unknown', () => {
    const { el } = setup(
      [
        game({ id: 'g1', number: 5, createdBy: 'me' }),
        game({ id: 'g2', number: 6, createdBy: 'ann' }),
        game({ id: 'g3', number: 7 }),
      ],
      { view: 'cards' },
    );
    expect(
      [...el.querySelectorAll('sfl-card')].map(c =>
        c.querySelector('.pub-by')?.textContent?.trim(),
      ),
    ).toEqual(['Created by you', 'Created by another person', undefined]);
  });

  it('the checklist shows what is missing and holds the confirm button back', () => {
    const { el, button } = setup(
      [
        game({
          statistics: [
            { playerId: 'a', teamId: 't1', isCaptain: true, position: null },
            { playerId: 'b', teamId: 't2', isCaptain: false, position: 'DEF' },
          ],
        }),
      ],
      { view: 'cards' },
    );
    const items = [
      ...el.querySelectorAll('[aria-label="Checklist before confirming"] li'),
    ].map(li => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(items).toContain('✗ Each team has exactly one captain not done');
    expect(button('Confirm and send to review')!.disabled).toBe(true);
  });

  it('a revoke asks for the number and a reason and sends the reason trimmed', () => {
    const { fixture, el, service, button } = setup(
      [game({ status: 'published', confirmations: [mine] })],
      { view: 'cards' },
    );
    button('Revoke publication')!.click();
    fixture.detectChanges();
    // Said before the click: the votes go, and a photo needs no revoke (S10.226)
    const form = el.querySelector('sfl-revoke-form')!;
    expect(form.textContent).toContain('Both confirmations are lost');
    expect(form.querySelector('a')?.getAttribute('href')).toMatch(
      /^\/admin\/wizard\/\d+\/7$/,
    );
    const submit = () =>
      el.querySelector(
        'sfl-card form button[type="submit"]',
      ) as HTMLButtonElement;
    expect(submit().disabled).toBe(true);
    const reason = el.querySelector('textarea') as HTMLTextAreaElement;
    reason.value = '  The score was wrong ';
    reason.dispatchEvent(new Event('input'));
    const typed = el.querySelector(
      'input[inputmode="numeric"]',
    ) as HTMLInputElement;
    typed.value = '7';
    typed.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(submit().disabled).toBe(false);
    (el.querySelector('sfl-card form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    expect(service.revoke).toHaveBeenCalledWith('g1', 'The score was wrong');
  });

  it('nothing matches: says so, with the way to a new game', () => {
    const { el, link } = setup([game({})], { view: 'cards', show: 'mine' });
    expect(el.textContent).toContain('No games match');
    expect(link('New game')?.getAttribute('href')).toBe('/admin/wizard');
  });
});

describe('the open items of "To check" (S10.100)', () => {
  const todo = (over: Record<string, unknown> = {}) => ({
    id: 'q1',
    kind: 'question',
    text: 'Who passed for the 2nd goal?',
    place: 'Goal order · #2',
    createdBy: 'ann',
    createdByName: 'Anna',
    createdAt: 'x',
    doneAt: null,
    replies: [],
    ...over,
  });
  const asked = (todos: unknown[]) => game({ createdBy: 'me', todos });
  const items = (el: HTMLElement) =>
    [...el.querySelectorAll('[data-open-todo]')].map(li =>
      li.textContent!.replace(/\s+/g, ' ').trim(),
    );

  it('a card lists the open ones: the words, the place and the author', () => {
    const { el } = setup(
      [
        asked([
          todo({
            replies: [
              { id: 'r', text: 'Ivo', createdBy: 'me', createdByName: 'Me' },
            ],
          }),
          todo({ id: 'q2', text: 'Closed one', doneAt: 'x' }),
        ]),
      ],
      { view: 'cards', roles: ['EDITOR'] },
    );
    expect(items(el)).toHaveLength(1);
    expect(items(el)[0]).toContain('Who passed for the 2nd goal?');
    expect(items(el)[0]).toContain('Goal order · #2');
    expect(items(el)[0]).toContain('closes: Anna');
    expect(items(el)[0]).toContain('answered');
    expect(items(el)[0]).toContain('Ivo');
    // Only its author closes it (S10.157)
    expect(el.querySelector('[data-open-todo] button')).toBeNull();
  });

  it('its author closes it from the list, and the season is read again', () => {
    const { el, service, store } = setup([asked([todo({ createdBy: 'me' })])], {
      view: 'cards',
      roles: ['MODERATOR'],
    });
    const before = store.initGamesStore.mock.calls.length;
    (
      el.querySelector(
        '[data-open-todo] button[aria-label^="Close"]',
      ) as HTMLButtonElement
    ).click();
    expect(service.patchTodo).toHaveBeenCalledWith('g1', 'q1', { done: true });
    expect(store.initGamesStore.mock.calls.length).toBe(before + 1);
  });

  it('the admin closes the item of another person with a reason', () => {
    const { fixture, el, service } = setup([asked([todo()])], {
      view: 'cards',
    });
    const item = el.querySelector('[data-open-todo]')!;
    (item.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const form = item.querySelector('form')!;
    const send = (reason: string) => {
      form.querySelector('input')!.value = reason;
      form.dispatchEvent(new Event('submit', { cancelable: true }));
    };
    send('  ');
    expect(service.patchTodo).not.toHaveBeenCalled();
    send('She left');
    expect(service.patchTodo).toHaveBeenCalledWith('g1', 'q1', {
      done: true,
      reason: 'She left',
    });
  });

  it('a row of the table opens the same list; a game without items has no button', () => {
    const { fixture, el } = setup([
      asked([todo()]),
      game({ id: 'g2', number: 8, createdBy: 'me' }),
    ]);
    const buttons = [
      ...el.querySelectorAll<HTMLButtonElement>('[data-todos-toggle]'),
    ];
    expect(
      buttons.map(b => b.textContent?.replace(/\s+/g, ' ').trim()),
    ).toEqual(['1 to check in game 7']);
    expect(items(el)).toEqual([]);
    buttons[0].click();
    fixture.detectChanges();
    expect(buttons[0].getAttribute('aria-expanded')).toBe('true');
    expect(items(el)).toHaveLength(1);
  });
});

describe('the calendar', () => {
  it('the season as the ribbon of Saturdays; a cell opens Edit or Fill in the wizard, no card', () => {
    const games = [
      game({ id: 'g1', number: 2, playedAt: new Date(2026, 0, 17) }),
      game({
        id: 'g2',
        number: 1,
        playedAt: new Date(2026, 0, 10),
        status: 'published',
      }),
      game({ id: 'g3', number: 3, status: 'new', statistics: [] }),
      game({ id: 'g4', number: 4, status: 'skipped', statistics: [] }),
    ];
    const { el } = setup(games, { view: 'calendar', missing: [8] });
    const cell = (n: number) =>
      el.querySelectorAll('sfl-season-ribbon .cell')[n - 1] as HTMLElement;
    expect(cell(2).classList).toContain('confirm');
    expect(cell(3).classList).toContain('new');
    expect(cell(1).classList).toContain('played');
    expect(el.querySelector('sfl-season-ribbon button')).toBeNull();

    expect(cell(1).getAttribute('href')).toBe('/admin/wizard/2026/1');
    expect(cell(2).getAttribute('href')).toBe('/admin/wizard/2026/2');
    expect(cell(3).getAttribute('href')).toBe('/admin/wizard/2026/3');
    expect(cell(4).tagName).toBe('SPAN');
    expect(cell(8).getAttribute('href')).toMatch(
      /^\/admin\/wizard\?date=\d{4}-\d{2}-\d{2}$/,
    );
    expect(el.querySelector('sfl-card')).toBeNull();
  });

  it('without the right to edit, a cell opens the wizard only for a game to check (S10.157)', () => {
    const games = [
      game({ id: 'g2', number: 1, status: 'published' }),
      game({ id: 'g1', number: 2 }),
    ];
    const { el } = setup(games, { view: 'calendar', roles: ['MODERATOR'] });
    const hrefs = [...el.querySelectorAll('sfl-season-ribbon a.cell')].map(a =>
      a.getAttribute('href'),
    );
    expect(hrefs).toContain('/admin/wizard/2026/2');
    expect(hrefs).not.toContain('/admin/wizard/2026/1');
    expect(hrefs).toContain('/games/details/2026/1');
  });
});

describe('the list with what needs work first (S10.197, FF_ADMIN_GAMES_QUEUE)', () => {
  const review = (over: Record<string, unknown> = {}) =>
    game({
      status: 'review',
      createdBy: 'ann',
      confirmations: [{ accountId: 'ann', at: 'x', name: 'Anna' }],
      ...over,
    });
  const work = (games: unknown[], options: Options = {}) => {
    const page = setup(games, { work: true, ...options });
    const text = (e: Element | null | undefined) =>
      e?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const sections = () =>
      [...page.el.querySelectorAll('[data-section]')].map(s => [
        s.getAttribute('data-section'),
        [...s.querySelectorAll('[data-number]')].map(r =>
          Number(r.getAttribute('data-number')),
        ),
      ]);
    const row = (n: number) =>
      page.el.querySelector<HTMLElement>(`[data-number="${n}"]`)!;
    const main = (n: number) =>
      row(n).querySelector<HTMLElement>('[data-main]');
    const more = (n: number) => {
      row(n).querySelector<HTMLElement>('sfl-more-menu button')!.click();
      page.fixture.detectChanges();
      return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    };
    const labels = (items: HTMLElement[]) => items.map(text);
    return { ...page, text, sections, row, main, more, labels };
  };

  it('need work, published, skipped; the newest first in each', () => {
    const { sections, el } = work(
      [
        game({ id: 'a', number: 1, status: 'published' }),
        game({ id: 'b', number: 2, status: 'published' }),
        game({ id: 'c', number: 3, status: 'skipped' }),
        game({ id: 'd', number: 4 }),
        review({ id: 'e', number: 6 }),
      ],
      { missing: [5] },
    );
    expect(sections()).toEqual([
      ['work', [6, 5, 4]],
      ['published', [2, 1]],
      ['skipped', [3]],
    ]);
    expect(
      el.querySelector('h1')!.closest('sfl-page-head')!.textContent,
    ).toContain('3 need work, 2 are published');
  });

  it('a row says what the game waits for and who confirmed it', () => {
    const { row, text } = work([review({ number: 6 })]);
    expect(text(row(6))).toContain('Your confirmation publishes it');
    expect(text(row(6))).toContain('1 of 2');
    expect(text(row(6))).toContain('Anna');
  });

  it('one main action in a row: confirm, finish, fill in, open', () => {
    const { main, text, service } = work(
      [
        review({ id: 'e', number: 6, version: 4 }),
        game({ id: 'n', number: 4, status: 'new', statistics: [] }),
        game({
          id: 'x',
          number: 3,
          statistics: [{ playerId: 'a', teamId: 't1' }],
        }),
        game({ id: 'w', number: 2, createdBy: 'ann' }),
        game({ id: 'p', number: 1, status: 'published' }),
      ],
      { missing: [5] },
    );
    expect([6, 5, 4, 3, 2, 1].map(n => text(main(n)))).toEqual([
      'Confirm',
      'Fill in',
      'Fill in',
      'Finish',
      'Review',
      'Open',
    ]);
    expect(main(5)!.getAttribute('href')).toMatch(
      /^\/admin\/wizard\?date=\d{4}-\d{2}-\d{2}$/,
    );
    expect(main(4)!.getAttribute('href')).toBe('/admin/wizard/2026/4');
    expect(main(1)!.getAttribute('href')).toBe('/games/details/2026/1');
    // A screen reader hears the game too
    expect(main(6)!.getAttribute('aria-label')).toBe('Confirm game 6');
    main(6)!.click();
    expect(service.confirm).toHaveBeenCalledWith('e', 4);
  });

  it('revoke is behind the three dots, never a red button in a row', () => {
    const { el, fixture, more, labels, service } = work([
      game({ id: 'p', number: 1, status: 'published' }),
    ]);
    expect(el.querySelector('.k-btn--danger')).toBeNull();
    const items = more(1);
    expect(labels(items)).toEqual(['Add photos or text', 'Revoke publication']);
    items[1].click();
    fixture.detectChanges();
    const form = el.querySelector('sfl-revoke-form form')!;
    const type = (selector: string, value: string) => {
      const field = form.querySelector<HTMLInputElement>(selector)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
    expect(submit.disabled).toBe(true);
    type('textarea', ' Wrong score ');
    type('input', '1');
    expect(submit.disabled).toBe(false);
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(service.revoke).toHaveBeenCalledWith('p', 'Wrong score');
  });

  it('my confirmation is taken back in the menu', () => {
    const { more, labels, service } = work([
      game({
        number: 7,
        status: 'review',
        createdBy: 'me',
        confirmations: [mine],
      }),
    ]);
    const items = more(7);
    expect(labels(items)).toEqual(['Edit', 'Take my confirmation back']);
    items[1].click();
    expect(service.unconfirm).toHaveBeenCalledWith('g1');
  });

  it('a moderator checks and confirms, he fills nothing in', () => {
    const { main, more, labels, text } = work(
      [review({ number: 6 }), game({ id: 'n', number: 4, statistics: [] })],
      { roles: ['MODERATOR'] },
    );
    expect(text(main(6))).toBe('Confirm');
    expect(labels(more(6))).toEqual(['Review', 'Check']);
    expect(text(main(4))).toBe('Check');
  });

  it('what is to check opens under the row: the checklist and the open items', () => {
    const { fixture, row, el } = work([
      game({
        number: 7,
        createdBy: 'me',
        statistics: [
          { playerId: 'a', teamId: 't1', isCaptain: true },
          { playerId: 'b', teamId: 't2', isCaptain: false },
        ],
        todos: [
          {
            id: 'q1',
            kind: 'question',
            text: 'Who passed?',
            createdBy: 'me',
            createdAt: 'x',
            doneAt: null,
            replies: [],
          },
        ],
      }),
    ]);
    const toggle = row(7).querySelector<HTMLElement>('[data-todos-toggle]')!;
    expect(toggle.textContent).toContain('2 to check');
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const details = el.querySelector(
      `#${toggle.getAttribute('aria-controls')}`,
    )!;
    expect(details.textContent).toContain('Each team has exactly one captain');
    expect(details.querySelector('[data-open-todo]')).not.toBeNull();
  });

  it('many weeks without a game do not bury the drafts: three, then a button', () => {
    const { fixture, sections, button } = work([game({ number: 1 })], {
      missing: [2, 3, 4, 5, 6],
    });
    expect(sections()[0]).toEqual(['work', [6, 5, 4, 1]]);
    button('2 more weeks without a game')!.click();
    fixture.detectChanges();
    expect(sections()[0]).toEqual(['work', [6, 5, 4, 3, 2, 1]]);
  });

  it('the filter of the address still works and has its counts', () => {
    const { sections, el } = work(
      [
        review({ number: 6 }),
        game({ id: 'p', number: 1, status: 'published' }),
      ],
      { show: 'confirm' },
    );
    expect(sections()).toEqual([['work', [6]]]);
    const show = el.querySelector<HTMLSelectElement>('select[data-show]')!;
    expect(show.value).toBe('confirm');
    expect([...show.options].map(o => o.text.trim())).toContain(
      'Published (1)',
    );
  });

  it('on a Saturday the game of today is the first thing to do', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 26, 8));
    try {
      const { sections, main, row, text } = work([game({ number: 13 })], {
        season: 2027,
        missing: [3],
      });
      expect(sections()[0]).toEqual(['work', [4, 13, 3]]);
      expect(text(row(4))).toContain('Today: the game is not started');
      expect(main(4)!.getAttribute('href')).toBe(
        '/admin/wizard?date=2026-12-26',
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('the published games of one captain', () => {
    const { fixture, el, sections } = work([
      game({ id: 'p', number: 1, status: 'published' }),
      game({
        id: 'q',
        number: 2,
        status: 'published',
        statistics: [{ playerId: 'z', teamId: 't1', isCaptain: true }],
      }),
    ]);
    el.querySelector<HTMLInputElement>('input[aria-label="Captain"]')!.click();
    fixture.detectChanges();
    // Nobody of the test has a name: the order is of the games
    [...el.querySelectorAll<HTMLElement>('[role="option"]')].at(-1)!.click();
    fixture.detectChanges();
    expect(sections()).toEqual([
      ['work', []],
      ['published', [2]],
    ]);
  });

  it('a card has no red button either', () => {
    const { el, button } = setup([game({ status: 'published' })], {
      work: true,
      view: 'cards',
    });
    expect(button('Revoke publication')).toBeUndefined();
    expect(el.querySelector('sfl-card sfl-more-menu')).not.toBeNull();
  });
});

describe('the friendly games (S10.228)', () => {
  const friendly = (over: Record<string, unknown> = {}) =>
    game({
      id: 'f1',
      number: 20260101,
      kind: 'friendly',
      playedAt: '2026-01-01T00:00:00.000Z',
      createdBy: 'me',
      statistics: [
        { playerId: 'a', teamId: 't1', isCaptain: true, isMVP: true },
        { playerId: 'b', teamId: 't2', isCaptain: true },
      ],
      ...over,
    });
  const league = [
    game({ id: 'g4', number: 4, status: 'published' }),
    game({ id: 'g5', number: 5, status: 'published' }),
  ];
  const text = (e: Element | null) =>
    e?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('stand between the Saturdays, one press publishes them', () => {
    const { el, service, fixture } = setup(league, { friendly: [friendly()] });
    expect(service.find).toHaveBeenCalledWith({
      season: 2026,
      kind: 'friendly',
    });
    const rows = [...el.querySelectorAll('[data-season-table] tbody tr')];
    expect(rows.map(r => text(r.querySelector('td')))).toEqual([
      'Game 4',
      'Friendly game',
      'Game 5',
    ]);
    const publish = [...rows[1].querySelectorAll('button')].find(
      b => text(b) === 'Publish',
    )!;
    expect(publish.disabled).toBe(false);
    publish.click();
    fixture.detectChanges();
    expect(service.confirm).toHaveBeenCalledWith('f1', undefined);
    // Both lists are read again
    expect(service.find).toHaveBeenCalledTimes(2);
  });

  it('a card asks for one confirmation and names no number', () => {
    const { el } = setup([], { friendly: [friendly()], view: 'cards' });
    expect(text(el.querySelector('.cards'))).toContain(
      'Friendly game · 1 January 2026',
    );
    expect(text(el.querySelector('.pub-count'))).toContain('0 of 1');
    expect(el.querySelectorAll('.slot')).toHaveLength(1);
    expect(text(el.querySelector('.cards'))).not.toMatch(
      /position|goal order/i,
    );
  });

  it('are not a week of the calendar', () => {
    const { el } = setup(league, { friendly: [friendly()], view: 'calendar' });
    expect(el.innerHTML).not.toContain('20260101');
  });

  it('in the list by need: marked Friendly, a published one is edited without a revoke', () => {
    const { el } = setup(league, {
      friendly: [friendly({ status: 'published' })],
      work: true,
    });
    const row = el.querySelector('[data-number="20260101"]')!;
    expect(text(row)).toContain('Friendly');
    expect(text(row)).toContain('counts for nothing');
    row.querySelector<HTMLButtonElement>('sfl-more-menu button')!.click();
    TestBed.tick();
    expect(document.body.textContent).not.toContain('Add photos or text');
  });
});
