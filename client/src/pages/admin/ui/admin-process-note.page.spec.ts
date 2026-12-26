import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { GamesStore, SeasonStore } from '@entities/game';
import { PlayersService } from '@entities/player';
import { GameNoteStore } from '@features/game-note';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProcessNotes } from '../model/process-notes';
import { AdminProcessNotePageComponent } from './admin-process-note.page';

const game = {
  id: 'g1',
  season: 2016,
  number: 3,
  status: 'new',
  statistics: [],
  staffNote: 'Reds 5:4 Blues',
  kornatovskyNote: '',
  version: 4,
};
const notes = { find: vi.fn(), saveNote: vi.fn(), skip: vi.fn() };
const dialog = { open: vi.fn() };
const snack = { open: vi.fn() };
let navigate: ReturnType<typeof vi.fn>;

async function setup(season = '2016', number = '3') {
  TestBed.overrideComponent(AdminProcessNotePageComponent, {
    set: {
      providers: [
        { provide: ProcessNotes, useValue: notes },
        {
          provide: PlayersService,
          useValue: { find: () => of([{ id: 'a', displayName: 'Alpha' }]) },
        },
      ],
    },
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MatDialog, useValue: dialog },
      { provide: MatSnackBar, useValue: snack },
      { provide: AuthService, useValue: authStub(['ADMIN']) },
      { provide: GamesStore, useValue: { initGamesStore: vi.fn() } },
      { provide: SeasonStore, useValue: { season: signal(2026) } },
    ],
  });
  navigate = vi
    .spyOn(TestBed.inject(Router), 'navigate')
    .mockResolvedValue(true) as never;
  const fixture = TestBed.createComponent(AdminProcessNotePageComponent);
  fixture.componentRef.setInput('season', season);
  fixture.componentRef.setInput('number', number);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const type = async (text: string) => {
    const area = el.querySelector('textarea')!;
    area.value = text;
    area.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const date = async (value: string) => {
    const [year, month, day] = value.split('-');
    const type = (id: string, text: string, event: string) => {
      const part = el.querySelector<HTMLInputElement>(`#process-date${id}`)!;
      part.value = text;
      part.dispatchEvent(new Event(event));
    };
    type('', day, 'input');
    type('-month', month, 'change');
    type('-year', year, 'input');
    el.querySelector('#process-date-year')!.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true }),
    );
    await fixture.whenStable();
  };
  const button = (text: string) =>
    [...el.querySelectorAll('button')].find(
      b => b.textContent?.trim() === text,
    );
  return { el, fixture, type, date, button };
}

describe('The note of an old game (S10.40)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    notes.find.mockReturnValue(of(null));
    notes.saveNote.mockImplementation((_, staffNote) =>
      of({ ...game, staffNote }),
    );
    notes.skip.mockReturnValue(of(game));
  });

  it('opens on the Saturday of the week, with the note kept before', async () => {
    notes.find.mockReturnValue(of(game));
    const { el, button } = await setup();
    const part = (id: string) =>
      el.querySelector<HTMLInputElement>(`#process-date${id}`)!.value;
    expect([part(''), part('-month'), part('-year')]).toEqual([
      '19',
      '12',
      '2015',
    ]);
    expect(el.querySelector('textarea')!.value).toBe('Reds 5:4 Blues');
    expect(button('Save for later')!.disabled).toBe(true);
    expect(button('No game: mark skipped')).toBeUndefined();
  });

  it('what is read in the text is shown while typing', async () => {
    const { el, type } = await setup();
    expect(el.textContent).toContain('Nothing yet.');
    await type('12.12.2015');
    expect(el.querySelector('.found .warn')?.textContent).toContain(
      'Another date: 12 December 2015',
    );
  });

  it('Save and continue keeps the text, opens the wizard and floats the note', async () => {
    const { fixture, type, button } = await setup();
    await type('the text');
    button('Save and continue')!.click();
    await fixture.whenStable();
    expect(notes.saveNote).toHaveBeenCalledWith(
      { season: 2016, number: 3 },
      'the text',
      undefined,
    );
    expect(navigate).toHaveBeenCalledWith(['/admin/wizard', 2016, 3]);
    expect(TestBed.inject(GameNoteStore).game()).toEqual({
      season: 2016,
      number: 3,
      day: '2015-12-19',
      note: 'the text',
      review: '',
    });
    expect(fixture.componentInstance.canLeave()).toBe(true);
  });

  it('a note that did not change is not written again', async () => {
    notes.find.mockReturnValue(of(game));
    const { button } = await setup();
    button('Save and continue')!.click();
    expect(notes.saveNote).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/admin/wizard', 2016, 3]);
  });

  it('Save for later goes back to the queue without a floating note', async () => {
    const { type, button } = await setup();
    await type('the text');
    button('Save for later')!.click();
    expect(navigate).toHaveBeenCalledWith(['/admin/process']);
    expect(TestBed.inject(GameNoteStore).game()).toBeNull();
  });

  it('a refused save stays on the page with the text', async () => {
    notes.saveNote.mockReturnValue(
      throwError(() => ({ status: 409, message: 'Changed' })),
    );
    const { el, fixture, type, button } = await setup();
    await type('the text');
    button('Save for later')!.click();
    await fixture.whenStable();
    expect(navigate).not.toHaveBeenCalled();
    expect(el.querySelector('textarea')!.value).toBe('the text');
    expect(button('Save for later')!.disabled).toBe(false);
  });

  it('a week without a game is marked skipped', async () => {
    const { button } = await setup();
    button('No game: mark skipped')!.click();
    expect(notes.skip).toHaveBeenCalledWith({ season: 2016, number: 3 });
    expect(navigate).toHaveBeenCalledWith(['/admin/process']);
  });

  it('another date opens its week and takes the typed text along, next to the note there', async () => {
    const { el, fixture, type, date } = await setup();
    await type('typed');
    await date('2015-12-12');
    expect(navigate).toHaveBeenCalledWith(['/admin/process', 2016, 2]);

    notes.find.mockReturnValue(of({ ...game, number: 2 }));
    fixture.componentRef.setInput('number', '2');
    await fixture.whenStable();
    expect(el.querySelector('textarea')!.value).toBe('Reds 5:4 Blues\n\ntyped');
  });

  it.each(['2015-12-18', '2009-12-05', '2099-01-03', ''])(
    'refuses the date %s',
    async value => {
      const { el, date } = await setup();
      await date(value);
      expect(navigate).not.toHaveBeenCalled();
      expect(el.querySelector('[role=alert]')?.textContent).toContain(
        'past Saturday',
      );
    },
  );

  it('a game that is being filled is opened in the wizard', async () => {
    notes.find.mockReturnValue(of({ ...game, status: 'draft' }));
    const { el } = await setup();
    expect(el.querySelector('textarea')).toBeNull();
    expect(el.querySelector('a[href="/admin/wizard/2016/3"]')).not.toBeNull();
  });

  it.each([
    ['2016', '90'],
    ['2005', '3'],
    ['x', '1'],
    ['2099', '3'],
  ])('there is no Saturday %s/%s', async (season, number) => {
    const { el } = await setup(season, number);
    expect(el.textContent).toContain('There is no such Saturday');
    expect(notes.find).not.toHaveBeenCalled();
  });

  it('asks before a text that is not saved is lost', async () => {
    dialog.open.mockReturnValue({ afterClosed: () => of(false) });
    const { fixture, type } = await setup();
    expect(fixture.componentInstance.canLeave()).toBe(true);
    await type('the text');
    expect(fixture.componentInstance.canLeave()).not.toBe(true);
    expect(dialog.open).toHaveBeenCalled();
  });
});
