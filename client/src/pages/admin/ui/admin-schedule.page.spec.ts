import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { GamesStore, SeasonStore } from '@entities/game';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { NEVER, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProcessNotes, WeekTakenError } from '../model/process-notes';
import { AdminSchedulePageComponent } from './admin-schedule.page';

const game = (number: number, status: string, more: object = {}) => ({
  id: `g${number}`,
  season: 2027,
  number,
  status,
  statistics: [],
  teams: [
    { id: 't1', name: 'BMW' },
    { id: 't2', name: 'HONDA' },
  ],
  metadata: { scoreFirstDraft: 6, scoreSecondDraft: 4 },
  ...more,
});
// S26/27, today is Friday 25 December 2026: games 1 to 3 have passed, game 4 is tomorrow
const season = [
  game(1, 'published', { statistics: [{}] }),
  game(2, 'draft', { statistics: [{}] }),
  game(5, 'skipped', { skipReason: 'Pitch is closed' }),
  game(6, 'new'),
];

const notes = { skip: vi.fn(), restore: vi.fn() };
const dialog = { open: vi.fn() };
const snack = { open: vi.fn() };
const initGamesStore = vi.fn();
const answer = (value: unknown) =>
  dialog.open.mockReturnValue({ afterClosed: () => of(value) });

async function setup({
  games = season as unknown[],
  show = undefined as string | undefined,
  working = 2027,
  auth = authStub(['ADMIN']),
  loading = false,
  error = null as string | null,
} = {}) {
  TestBed.overrideComponent(AdminSchedulePageComponent, {
    set: { providers: [{ provide: ProcessNotes, useValue: notes }] },
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MatDialog, useValue: dialog },
      { provide: MatSnackBar, useValue: snack },
      { provide: AuthService, useValue: auth },
      { provide: SeasonStore, useValue: { season: signal(working) } },
      {
        provide: GamesStore,
        useValue: {
          gamesEntities: signal(games),
          loading: signal(loading),
          error: signal(error),
          initGamesStore,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(AdminSchedulePageComponent);
  if (show) fixture.componentRef.setInput('show', show);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const row = (number: number) =>
    el.querySelector<HTMLElement>(`[data-week="${number}"]`)!;
  const click = (number: number, text: string) => {
    [...row(number).querySelectorAll('button')]
      .find(b => b.textContent?.trim() === text)!
      .click();
    fixture.detectChanges();
  };
  const tabs = () =>
    [...el.querySelectorAll('sfl-segmented button')].map(b =>
      b.textContent?.trim(),
    );
  return { el, row, click, tabs, fixture };
}

describe('Schedule (S10.32)', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      now: new Date('2026-12-25T10:00:00Z'),
      toFake: ['Date'],
    });
    vi.clearAllMocks();
    notes.skip.mockReturnValue(of({}));
    notes.restore.mockReturnValue(of({}));
  });
  afterEach(() => vi.useRealTimers());

  it('opens on the Saturdays ahead, the nearest first and marked as the next game', async () => {
    const { el, row, tabs } = await setup();
    expect(tabs()).toEqual(['Upcoming 49', 'Past 3', 'Skipped 1']);
    expect(el.querySelector('li')?.getAttribute('data-week')).toBe('4');
    expect(row(4).textContent).toContain('26 December 2026');
    expect(row(4).textContent).toContain('Next game');
    expect(row(4).textContent).toContain('Planned');
    expect(row(5).textContent).toContain('Pitch is closed');
    expect(row(6).textContent).toContain('Planned');
  });

  it('the past is newest first, with the score, a draft and a week without a record', async () => {
    const { el, row } = await setup({ show: 'past' });
    const order = [...el.querySelectorAll('[data-week]')].map(li =>
      li.getAttribute('data-week'),
    );
    expect(order).toEqual(['3', '2', '1']);
    expect(row(3).textContent).toContain('No record');
    expect(row(2).textContent).toContain('Draft');
    expect(row(1).textContent).toContain('Published');
    expect(row(1).textContent).toContain('6 : 4');
    expect(row(1).textContent).not.toContain('Mark skipped');
    expect(row(2).textContent).not.toContain('Mark skipped');
  });

  it('a week without a record opens a new game on its day, a saved one its own game', async () => {
    const { row } = await setup();
    expect(row(4).querySelector('a')?.getAttribute('href')).toBe(
      '/admin/wizard?date=2026-12-26',
    );
    expect(row(6).querySelector('a')?.getAttribute('href')).toBe(
      '/admin/wizard/2027/6',
    );
  });

  it('marks a week as skipped with the reason and reads the season again', async () => {
    answer('Storm');
    const { click } = await setup();
    click(4, 'Mark skipped');
    expect(dialog.open.mock.calls[0][1].data.reason).toMatchObject({
      optional: true,
      max: 200,
    });
    expect(notes.skip).toHaveBeenCalledWith(
      { season: 2027, number: 4 },
      'Storm',
    );
    expect(initGamesStore).toHaveBeenCalledWith({ season: 2027 });
  });

  it('the reason may be empty; a cancel changes nothing', async () => {
    const { click } = await setup();
    answer('');
    click(4, 'Mark skipped');
    expect(notes.skip).toHaveBeenCalledWith({ season: 2027, number: 4 }, '');
    notes.skip.mockClear();
    for (const cancel of [false, undefined]) {
      answer(cancel);
      click(4, 'Mark skipped');
    }
    expect(notes.skip).not.toHaveBeenCalled();
  });

  it('undoes the skip', async () => {
    const { click, el } = await setup({ show: 'skipped' });
    expect(el.querySelectorAll('[data-week]')).toHaveLength(1);
    click(5, 'Undo');
    expect(notes.restore).toHaveBeenCalledWith({ season: 2027, number: 5 });
    expect(initGamesStore).toHaveBeenCalled();
  });

  it('a week taken meanwhile says why and is read again', async () => {
    answer('');
    notes.skip.mockReturnValue(
      throwError(() => new WeekTakenError('This game is already being filled')),
    );
    const { click } = await setup();
    click(4, 'Mark skipped');
    expect(JSON.stringify(snack.open.mock.calls)).toContain(
      'This game is already being filled',
    );
    expect(initGamesStore).toHaveBeenCalled();
  });

  it('the buttons wait while a week is being written', async () => {
    answer('');
    notes.skip.mockReturnValue(NEVER);
    const { click, row } = await setup();
    click(4, 'Mark skipped');
    expect(row(6).querySelector('button')?.disabled).toBe(true);
  });

  it('who may not edit games only reads', async () => {
    const auth = { ...authStub(['ADMIN']), can: () => false };
    const { row } = await setup({ auth: auth as never });
    expect(row(4).querySelector('button, a')).toBeNull();
  });

  it('a season that is over opens on its past', async () => {
    const { tabs, el } = await setup({ games: [], working: 2026 });
    expect(tabs()[0]).toBe('Upcoming 0');
    expect(el.querySelector('[data-week]')?.textContent).toContain('No record');
  });

  it('a tab goes to the address', async () => {
    const { el } = await setup();
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    [...el.querySelectorAll<HTMLElement>('sfl-segmented button')][2].click();
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { show: 'skipped' } }),
    );
  });

  it('a season that did not load offers to try again', async () => {
    const { el } = await setup({ games: [], error: 'down' });
    [...el.querySelectorAll('button')]
      .find(b => b.textContent?.trim() === 'Try again')!
      .click();
    expect(initGamesStore).toHaveBeenCalledWith({ season: 2027 });
  });
});
