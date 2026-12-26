import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import {
  GameService,
  GamesStore,
  ProcessQueueStore,
  SeasonStore,
} from '@entities/game';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProcessNotes } from '../model/process-notes';
import { AdminProcessPageComponent } from './admin-process.page';

const zero = { waiting: 0, started: 0, published: 0, skipped: 0, withNote: 0 };
const summary = {
  total: 100,
  waiting: 60,
  withNote: 2,
  started: 3,
  published: 30,
  skipped: 7,
  archive: 1617,
  next: { season: 2016, number: 3 },
  seasons: [
    { ...zero, season: 2011, waiting: 40 },
    {
      ...zero,
      season: 2016,
      waiting: 20,
      started: 3,
      published: 30,
      skipped: 7,
    },
  ],
};
const weeks = [
  { season: 2016, number: 3, state: 'waiting', gameId: 'g1', note: 'Reds 5:4' },
  { season: 2016, number: 2, state: 'waiting', gameId: null, note: '' },
  { season: 2016, number: 1, state: 'started', gameId: 'g3', note: '' },
];
const api = { queueWeeks: vi.fn() };
const notes = { skip: vi.fn() };
const dialog = { open: vi.fn() };
const initGamesStore = vi.fn();

async function setup(
  inputs: Record<string, string> = {},
  roles = ['ADMIN'],
  auth = authStub(roles),
) {
  TestBed.overrideComponent(AdminProcessPageComponent, {
    set: { providers: [{ provide: ProcessNotes, useValue: notes }] },
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: GameService, useValue: api },
      { provide: MatDialog, useValue: dialog },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: AuthService, useValue: auth },
      { provide: GamesStore, useValue: { initGamesStore } },
      { provide: SeasonStore, useValue: { season: signal(2026) } },
      {
        provide: ProcessQueueStore,
        useValue: {
          summary: signal(summary),
          failed: signal(false),
          load: vi.fn(),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(AdminProcessPageComponent);
  for (const [name, value] of Object.entries(inputs))
    fixture.componentRef.setInput(name, value);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...el.querySelectorAll('button')].find(
      b => b.textContent?.trim() === text,
    )!;
  return { el, fixture, button };
}

describe('Process games (S10.40)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.queueWeeks.mockReturnValue(of({ total: 25, weeks }));
    notes.skip.mockReturnValue(of({}));
    dialog.open.mockReturnValue({ afterClosed: () => of(true) });
  });

  it('sums up the queue: waiting, with and without a note, in work, processed, archive', async () => {
    const { el } = await setup();
    const text = el.querySelector('.k-grid-kpi')!.textContent!;
    for (const part of [
      '60',
      'of 100 Saturdays',
      '58 without a note',
      '37',
      '30 published, 7 skipped',
    ])
      expect(text).toContain(part);
    expect(
      el.querySelector('a[href="/admin/process/2016/3"]')?.textContent,
    ).toContain('Process the next one');
  });

  it('the chart starts in 1980 and is read aloud', async () => {
    const { el } = await setup();
    expect(el.querySelector('.legend')?.textContent).toContain(
      'Archive 1980–2010: 1617 Saturdays',
    );
    const chart = el.querySelector('.chart')!;
    expect(chart.querySelectorAll('.archive')).toHaveLength(31);
    expect(chart.children).toHaveLength(33);
    expect(chart.getAttribute('aria-label')).toContain(
      '20 waiting, 3 in work, 37 processed',
    );
  });

  it('a row shows the day, the start of the note and what to do with it', async () => {
    const { el } = await setup();
    const [withNote, without, started] = el.querySelectorAll('.queue li');
    expect(withNote.textContent).toContain('19 December 2015');
    expect(withNote.textContent).toContain('Reds 5:4');
    expect(withNote.textContent).not.toContain('Mark skipped');
    expect(without.textContent).toContain('No note');
    expect(without.textContent).toContain('Mark skipped');
    expect(started.querySelector('a')?.getAttribute('href')).toBe(
      '/admin/wizard/2016/1',
    );
  });

  it('asks the server for the filter and the season of the address', async () => {
    await setup({ show: 'no-note', season: '2016' });
    expect(api.queueWeeks).toHaveBeenCalledWith({
      show: 'no-note',
      season: 2016,
      offset: 0,
      limit: 20,
    });
  });

  it('a filter goes to the address', async () => {
    const { button } = await setup();
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    button('In work').click();
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { show: 'started' } }),
    );
  });

  it('Show more adds the next portion', async () => {
    const { el, fixture, button } = await setup();
    api.queueWeeks.mockReturnValue(
      of({ total: 25, weeks: [{ ...weeks[1], season: 2015 }] }),
    );
    button('Show more').click();
    await fixture.whenStable();
    expect(api.queueWeeks).toHaveBeenLastCalledWith(
      expect.objectContaining({ offset: 3 }),
    );
    expect(el.querySelectorAll('.queue li')).toHaveLength(4);
  });

  it('Mark skipped asks first, then counts again', async () => {
    const { fixture, button } = await setup();
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(false) });
    button('Mark skipped').click();
    expect(notes.skip).not.toHaveBeenCalled();

    button('Mark skipped').click();
    await fixture.whenStable();
    expect(notes.skip).toHaveBeenCalledWith(
      expect.objectContaining({ season: 2016, number: 2 }),
    );
    expect(initGamesStore).toHaveBeenCalledWith({ season: 2026 });
    expect(api.queueWeeks).toHaveBeenCalledTimes(2);
  });

  it('the archive is counted, nothing waits in it and the server is not asked', async () => {
    const { el } = await setup({ show: 'archive' });
    expect(api.queueWeeks).not.toHaveBeenCalled();
    expect(el.querySelectorAll('.queue li')).toHaveLength(31);
    expect(el.querySelector('.queue a')).toBeNull();
  });

  it('who may only look does not see the actions', async () => {
    const auth = authStub(['MODERATOR']);
    const { el } = await setup({}, [], {
      ...auth,
      can: (p: string) => p === 'games.missing',
    } as typeof auth);
    expect(el.textContent).not.toContain('Mark skipped');
    expect(el.querySelector('a[href^="/admin/process/"]')).toBeNull();
  });

  it('a failed list offers to try again', async () => {
    api.queueWeeks.mockReturnValueOnce(throwError(() => new Error('x')));
    const { el, fixture, button } = await setup();
    expect(el.textContent).toContain('The list was not loaded');
    button('Try again').click();
    await fixture.whenStable();
    expect(el.querySelectorAll('.queue li')).toHaveLength(3);
  });
});
