import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { SeasonStore } from '@entities/game';
import { PlayersStore } from '@entities/player';
import { seasonOf } from '@sfl/domain';
import type { SeasonClosing } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SeasonClosingService } from '../api/season-closing.service';
import { AdminSeasonClosePageComponent } from './admin-season-close.page';
import { SeasonCloseBannerComponent } from './season-close-banner';

const task = (
  key: SeasonClosing['tasks'][number]['key'],
  over: Partial<SeasonClosing['tasks'][number]> = {},
): SeasonClosing['tasks'][number] => ({
  key,
  title: `Task ${key}`,
  text: `About ${key}`,
  state: 'open',
  stale: false,
  by: null,
  at: null,
  reason: null,
  ...over,
});

const base: SeasonClosing = {
  season: 2026,
  ended: 'calendar',
  closed: null,
  tasks: [
    task('games'),
    task('tournament'),
    task('statistics', {
      state: 'done',
      by: 'Nick',
      at: '2026-12-25T10:00:00.000Z',
    }),
    task('next-season', { state: 'done' }),
    task('forecast', { state: 'skipped', reason: 'Too few', by: 'Nick' }),
  ],
  unfinished: [
    { number: 10, problem: 'not-published' },
    { number: 11, problem: 'missing' },
  ],
  tournament: null,
  statistics: null,
  log: [],
};
const ready: SeasonClosing = {
  ...base,
  unfinished: [],
  tasks: base.tasks.map(t => ({ ...t, state: 'done' })),
  tournament: {
    entrants: ['a', 'b'],
    champion: 'a',
    standings: [
      { id: 'a', games: 9, w: 6, d: 1, l: 2, rate: 67, few: false },
      { id: 'b', games: 9, w: 2, d: 1, l: 6, rate: 22, few: false },
    ],
  },
  statistics: {
    players: [
      {
        playerId: 'a',
        games: 9,
        goals: 7,
        ancient: 12,
        positional: null,
        mvp: 2,
      },
      {
        playerId: 'b',
        games: 9,
        goals: 4,
        ancient: 8,
        positional: null,
        mvp: 3,
      },
    ],
    leaders: { ancient: ['a'], positional: [] },
    mvp: ['b'],
  },
};
const closedOne: SeasonClosing = {
  ...ready,
  closed: { at: '2026-12-25T10:00:00.000Z', by: 'Nick' },
  log: [
    {
      action: 'closed',
      by: 'Nick',
      at: '2026-12-25T10:00:00.000Z',
      reason: null,
    },
  ],
};

function api(first: SeasonClosing, pending: number | null = 2026) {
  return {
    overview: vi.fn(() => of({ working: seasonOf(new Date()), pending })),
    get: vi.fn(() => of(first)),
    run: vi.fn(() => of(ready)),
    skip: vi.fn(() => of(ready)),
    unskip: vi.fn(() => of(base)),
    close: vi.fn(() => of(closedOne)),
    reopen: vi.fn(() => of(ready)),
  };
}

function configure(
  service: ReturnType<typeof api>,
  { roles = ['ADMIN'], answer = true as unknown } = {},
) {
  const open = vi.fn(() => ({ afterClosed: () => of(answer) }));
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: MatDialog, useValue: { open } },
      { provide: AuthService, useValue: authStub(roles) },
      { provide: SeasonClosingService, useValue: service },
    ],
  });
  return open;
}

function page(
  first: SeasonClosing,
  options: { season?: string; answer?: unknown } = {},
) {
  const service = api(first);
  const open = configure(service, { answer: options.answer ?? true });
  TestBed.overrideComponent(AdminSeasonClosePageComponent, {
    set: {
      providers: [
        {
          provide: PlayersStore,
          useValue: {
            playersEntities: signal([
              { id: 'a', displayName: 'Ace', shortName: 'Ace' },
              { id: 'b', displayName: 'Bob', shortName: 'Bob' },
            ]),
          },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(AdminSeasonClosePageComponent);
  fixture.componentRef.setInput('season', options.season);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const row = (key: string) => el.querySelector(`[data-task="${key}"]`)!;
  const button = (label: string, within: Element = el) =>
    [...within.querySelectorAll('button')].find(b =>
      b.textContent?.includes(label),
    );
  const click = (label: string, within: Element = el) => {
    button(label, within)!.click();
    fixture.detectChanges();
  };
  return { el, service, open, row, button, click };
}

describe('AdminSeasonClosePageComponent (S10.140)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('opens the season that waits; the address may ask for another', () => {
    const { el, service } = page(base);
    expect(service.get).toHaveBeenCalledWith(2026);
    expect(el.querySelector('h1')?.textContent).toContain(
      'Close season S25/26',
    );
    expect(page(base, { season: '2024' }).service.get).toHaveBeenCalledWith(
      2024,
    );
  });

  it('every task has its state in words, who did it and why it is not needed', () => {
    const { row } = page(base);
    expect(row('tournament').textContent).toContain('To do');
    expect(row('statistics').textContent).toContain('Done');
    expect(row('statistics').textContent).toContain('Nick');
    expect(row('forecast').textContent).toContain('Not needed');
    expect(row('forecast').textContent).toContain('Too few');
  });

  it('the games not finished are links: a saved one to its page, a missing one to its Saturday', () => {
    const { row, button } = page(base);
    const links = [...row('games').querySelectorAll('a')].map(a =>
      a.getAttribute('href'),
    );
    expect(links).toEqual([
      '/admin/wizard/2026/10',
      '/admin/wizard?date=2026-02-14',
    ]);
    expect(row('games').textContent).toContain('2 games');
    // Checked by itself: nothing to run
    expect(button('Do it', row('games'))).toBeUndefined();
  });

  it('a task is run, run again, marked as not needed with a reason, and the mark taken back', () => {
    const first = page(base);
    first.click('Do it', first.row('tournament'));
    expect(first.service.run).toHaveBeenCalledWith(2026, 'tournament');

    const again = page(base);
    again.click('Do again', again.row('statistics'));
    expect(again.service.run).toHaveBeenCalledWith(2026, 'statistics');

    const skipped = page(base, { answer: 'No tournament' });
    skipped.click('Not needed', skipped.row('tournament'));
    expect(skipped.service.skip).toHaveBeenCalledWith(
      2026,
      'tournament',
      'No tournament',
    );

    const back = page(base);
    back.click('Needed after all', back.row('forecast'));
    expect(back.service.unskip).toHaveBeenCalledWith(2026, 'forecast');
  });

  it('a result made of other games says so', () => {
    const { row } = page({
      ...base,
      tasks: [task('tournament', { stale: true })],
    });
    expect(row('tournament').textContent).toContain('changed since');
  });

  it('is closed only when nothing is left, after a question', () => {
    expect(page(base).button('Close season S25/26')!.disabled).toBe(true);

    const refused = page(ready, { answer: false });
    refused.click('Close season S25/26');
    expect(refused.service.close).not.toHaveBeenCalled();

    const { service, click, el } = page(ready);
    click('Close season S25/26');
    expect(service.close).toHaveBeenCalledWith(2026);
    expect(el.textContent).toContain('Closed');
    expect(service.overview).toHaveBeenCalledTimes(2);
  });

  it('a closed season shows its journal and opens again with a reason; its tasks have no buttons', () => {
    const { row, click, service, el } = page(closedOne, {
      answer: 'A wrong score',
    });
    expect(row('statistics').querySelector('button')).toBeNull();
    expect(el.querySelector('[data-journal]')?.textContent).toContain('Nick');
    click('Open again');
    expect(service.reopen).toHaveBeenCalledWith(2026, 'A wrong score');
  });

  it('shows the results by the names of the players', () => {
    const results = page(ready).el.querySelector('[data-results]')!;
    expect(results.querySelector('[data-champion]')?.textContent).toContain(
      'Ace',
    );
    expect(results.querySelector('[data-best]')?.textContent).toContain('Ace');
    expect(results.querySelector('[data-best]')?.textContent).toContain('12');
    expect(results.querySelector('[data-mvp]')?.textContent).toContain('Bob');
    expect(page(base).el.querySelector('[data-results]')).toBeNull();
  });

  it('a season that goes on can only be looked at', () => {
    const { el, row } = page(
      { ...base, season: 2027, ended: null },
      {
        season: '2027',
      },
    );
    expect(el.textContent).toContain('27 Nov 2027');
    expect(row('tournament').querySelector('button')).toBeNull();
  });

  it('a refusal of the server is said, the list stays', () => {
    const service = api(base);
    service.run.mockReturnValue(
      throwError(() => ({
        status: 409,
        code: 'CONFLICT',
        message: 'Closed',
      })) as never,
    );
    configure(service);
    TestBed.overrideComponent(AdminSeasonClosePageComponent, {
      set: {
        providers: [
          { provide: PlayersStore, useValue: { playersEntities: signal([]) } },
        ],
      },
    });
    const fixture = TestBed.createComponent(AdminSeasonClosePageComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const run = el.querySelector<HTMLButtonElement>(
      '[data-task="tournament"] button',
    )!;
    run.click();
    fixture.detectChanges();
    expect(TestBed.inject(MatSnackBar).open).toHaveBeenCalled();
    expect(el.querySelector('[data-task="tournament"]')).not.toBeNull();
    expect(run.disabled).toBe(false);
  });
});

describe('SeasonCloseBannerComponent (S10.140)', () => {
  beforeEach(() => localStorage.clear());

  function banner(
    pending: number | null,
    options: { roles?: string[]; game?: object } = {},
  ) {
    const service = api(base, pending);
    configure(service, { roles: options.roles });
    const fixture = TestBed.createComponent(SeasonCloseBannerComponent);
    if (options.game) fixture.componentRef.setInput('game', options.game);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { el, service, fixture, link: () => el.querySelector('a') };
  }

  it('leads who closes seasons to the season that is over', () => {
    const { link } = banner(2026);
    expect(link()?.textContent).toContain('Close season S25/26');
    expect(link()?.getAttribute('href')).toBe(
      '/admin/season-close?season=2026',
    );
  });

  it('is not shown when nothing waits or the person does not close seasons', () => {
    expect(banner(null).link()).toBeNull();
    expect(banner(2026, { roles: ['EDITOR'] }).link()).toBeNull();
  });

  it('in the wizard only at the last game of that season, asked again when it is saved', () => {
    const last = { season: 2026, number: 52, status: 'new' };
    expect(banner(2026, { game: { ...last, number: 51 } }).link()).toBeNull();
    expect(banner(2026, { game: { ...last, season: 2025 } }).link()).toBeNull();

    const { link, service, fixture } = banner(2026, { game: last });
    expect(link()).not.toBeNull();
    const asked = service.overview.mock.calls.length;
    fixture.componentRef.setInput('game', { ...last, status: 'draft' });
    fixture.detectChanges();
    expect(service.overview.mock.calls.length).toBe(asked + 1);
  });

  it('the answer starts the next season in the menu', () => {
    const service = api(base, null);
    const next = seasonOf(new Date()) + 1;
    service.overview.mockReturnValue(of({ working: next, pending: null }));
    configure(service);
    TestBed.createComponent(SeasonCloseBannerComponent).detectChanges();
    expect(TestBed.inject(SeasonStore).season()).toBe(next);
  });
});
