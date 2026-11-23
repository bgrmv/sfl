import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { GameService, GamesStore } from '@entities/game';
import { AuthService } from '@shared/auth/auth.service';
import { of } from 'rxjs';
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
  view: 'todo' | 'mine' | 'all' | undefined = 'todo',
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
        useValue: {
          user: signal({ id: 'me', email: 'a@b.c', roles }),
          isAdmin: signal(roles.includes('ADMIN')),
        },
      },
    ],
  });
  TestBed.overrideComponent(AdminConfirmPageComponent, {
    set: {
      providers: [
        { provide: GameService, useValue: service },
        { provide: GamesStore, useValue: store },
      ],
    },
  });
  const fixture = TestBed.createComponent(AdminConfirmPageComponent);
  fixture.componentRef.setInput('view', view);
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
      'mine',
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
    const mine = setup(games, ['ADMIN'], 'mine').el;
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

  it('"To confirm" lists the drafts I have not confirmed; "Confirmed by me" the games with my confirmation', () => {
    const games = [
      game({ id: 'g1', number: 7 }),
      game({
        id: 'g2',
        number: 6,
        confirmations: [{ accountId: 'me', at: 'x' }],
      }),
      game({
        id: 'g3',
        number: 5,
        status: 'published',
        confirmations: [
          { accountId: 'me', at: 'x' },
          { accountId: 'other', at: 'y' },
        ],
      }),
      game({ id: 'g4', number: 4, status: 'new', statistics: [] }),
    ];
    const titles = (el: HTMLElement) =>
      [...el.querySelectorAll('sfl-card h2')].map(h => h.textContent!.trim());

    const todo = setup(games);
    expect(todo.el.querySelector('h1')?.textContent).toContain('To confirm');
    expect(titles(todo.el)).toEqual([expect.stringContaining('Game 7')]);

    const mine = setup(games, ['ADMIN'], 'mine');
    expect(mine.el.querySelector('h1')?.textContent).toContain(
      'Confirmed by me',
    );
    expect(titles(mine.el)).toEqual([
      expect.stringContaining('Game 6'),
      expect.stringContaining('Game 5'),
    ]);
  });

  it('"All games" shows the season as a ribbon of Saturdays; a picked one opens its game', () => {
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
    const season = el.querySelector('#season') as HTMLSelectElement;
    season.value = '2026';
    season.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(el.querySelector('h1')?.textContent).toContain('All games');
    expect(service.find).toHaveBeenLastCalledWith({ season: 2026 });
    const cell = (n: number) =>
      el.querySelector(`sfl-season-ribbon li:nth-child(${n}) .cell`)!;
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
    const season = el.querySelector('#season') as HTMLSelectElement;
    season.value = '2026';
    season.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const cell = el.querySelector('sfl-season-ribbon li:nth-child(5) .cell')!;
    expect(cell.classList).toContain('new');
    expect(cell.getAttribute('aria-label')).toContain('being filled');
  });

  it('the publication strip names who confirmed it, me as "you", and the free place', () => {
    const { el } = setup(
      [
        game({
          confirmations: [{ accountId: 'me', name: 'Admin', at: 'x' }],
        }),
      ],
      ['ADMIN'],
      'mine',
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
      'mine',
    );

    button('Revoke publication')!.click();
    fixture.detectChanges();
    expect(
      (el.querySelector('form button[type="submit"]') as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    const reason = el.querySelector('textarea') as HTMLTextAreaElement;
    reason.value = '  The score was wrong ';
    reason.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    // The reason alone is not enough: the number of the game is typed too
    expect(
      (el.querySelector('form button[type="submit"]') as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    const typed = el.querySelector(
      'input[inputmode="numeric"]',
    ) as HTMLInputElement;
    typed.value = '7';
    typed.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    fixture.detectChanges();

    expect(service.revoke).toHaveBeenCalledWith('g1', 'The score was wrong');
  });

  it('a moderator confirms but has no revoke button; the revoked reason is shown on the draft', () => {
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
      'mine',
    );
    expect(published.el.textContent).toContain('Published');
    expect(published.button('Revoke publication')).toBeUndefined();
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
    expect(items).toContain('✗ An MVP is chosen not done');
    expect(items).toContain('✓ Both teams are in the game done');
    expect(button('Confirm: the game is correct')!.disabled).toBe(true);
  });

  it('says there is nothing to review now and where to go; a route without data is "To confirm"', () => {
    // The router binds a missing route data as undefined
    const { el } = setup([], ['ADMIN'], undefined);
    expect(el.querySelector('h1')?.textContent).toContain('To confirm');
    expect(el.textContent).toContain('No games to review right now');
    const links = [...el.querySelectorAll('sfl-state a, .k-state a, a')].map(
      a => a.getAttribute('href'),
    );
    expect(links).toContain('/admin/games');
    expect(links).toContain('/admin/wizard');
  });
});
