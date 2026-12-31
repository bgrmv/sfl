import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MediaService } from '@entities/media';
import type { MediaDTO } from '@sfl/schemas';
import { type Observable, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { WizardState } from '../../model/wizard.state';
import { WizardMediaStepComponent } from './wizard-media-step';

const photo = (id: string, over: Partial<MediaDTO> = {}): MediaDTO => ({
  id,
  kind: 'photo',
  source: 'upload',
  status: 'published',
  caption: `Photo ${id}`,
  season: 2026,
  takenAt: null,
  gameId: null,
  playerIds: [],
  tagIds: [],
  variants: [{ size: 320, width: 320, height: 240 }],
  videoId: null,
  createdAt: null,
  ...over,
});

function setup(
  gameId: string | null,
  locked = false,
  first: Partial<MediaDTO> = {},
  published = false,
) {
  const mediaCount = signal(0);
  const updateGame = vi.fn();
  const w = {
    store: { gameId: signal(gameId), updateGame },
    game: signal({ season: 2026, number: 3 }),
    mediaLocked: signal(locked),
    locked: signal(locked),
    published: signal(published),
    mediaCount,
    everybodyToMark: signal([]),
    squadToMark: signal([
      { id: 'p1', label: 'Falcon', nickname: '' },
      { id: 'p2', label: 'Viper', nickname: '' },
    ]),
    nameOf: () => '',
  };
  const media = {
    find: vi.fn(() =>
      of([photo('a', { gameId, playerIds: ['p1'], ...first })]),
    ),
    update: vi.fn((id: string, input: object): Observable<MediaDTO> =>
      of(photo(id, { gameId, ...input })),
    ),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: WizardState, useValue: w },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
    ],
  });
  TestBed.overrideComponent(WizardMediaStepComponent, {
    set: { providers: [{ provide: MediaService, useValue: media }] },
  });
  const fixture = TestBed.createComponent(WizardMediaStepComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = (name: string) => {
    [...el.querySelectorAll('button')]
      .find(
        b =>
          b.getAttribute('aria-label') === name ||
          b.textContent?.trim() === name,
      )!
      .click();
    fixture.detectChanges();
  };
  return { el, fixture, media, mediaCount, updateGame, click };
}

describe('the step Media of the wizard', () => {
  it('a game that is not saved is saved first', () => {
    const w = setup(null);
    expect(w.media.find).not.toHaveBeenCalled();
    expect(w.el.querySelector('sfl-media-upload')).toBeNull();
    w.click('Save the game');
    expect(w.updateGame).toHaveBeenCalled();
  });

  it('tells the two tags the files get by themselves (S15.34)', () => {
    expect(setup('g1').el.textContent).toContain(
      'the tags #S25/26 #S25/26-3 by itself',
    );
  });

  it('reads the photos of the game, those of a draft too, and tells their number', () => {
    const w = setup('g1');
    expect(w.media.find).toHaveBeenCalledWith(
      expect.objectContaining({ gameId: 'g1', all: true }),
    );
    expect(w.mediaCount()).toBe(1);
  });

  it('counts the video of the game; over ten minutes is a warning, not a refusal (S15.20)', () => {
    const video = (duration: number) =>
      setup('g1', false, { kind: 'video', duration }).el.textContent!;
    expect(video(600)).toContain('10:00 of video');
    TestBed.resetTestingModule();
    expect(video(600)).not.toContain('More than 10 minutes');
    TestBed.resetTestingModule();
    expect(video(601)).toContain('More than 10 minutes');
  });

  it('only who played is offered, a mark is saved at once and can be taken off', () => {
    const w = setup('g1');
    expect(
      [...w.el.querySelectorAll('[data-player]')].map(b =>
        b.textContent?.trim(),
      ),
    ).toEqual(['Falcon', 'Viper']);
    w.click('Viper');
    expect(w.media.update).toHaveBeenCalledWith('a', {
      playerIds: ['p1', 'p2'],
    });
    w.click('Falcon');
    expect(w.media.update).toHaveBeenLastCalledWith('a', { playerIds: ['p2'] });
  });

  it('taking out leaves the photo in the album without the game', () => {
    const w = setup('g1');
    w.click('Take out of the game');
    expect(w.media.update).toHaveBeenCalledWith('a', { gameId: null });
    expect(w.mediaCount()).toBe(0);
  });

  it('a new photo stands where the server puts it: after the numbered ones, else by time', () => {
    const w = setup('g1', false, { takenAt: '2026-12-27T19:00:00.000Z' });
    const step = w.fixture.componentInstance;
    step['add'](
      photo('b', { gameId: 'g1', takenAt: '2026-12-27T18:00:00.000Z' }),
    );
    expect(step['items']().map(m => m.id)).toEqual(['b', 'a']);
    step['items'].update(list => list.map((m, i) => ({ ...m, place: i + 1 })));
    step['add'](
      photo('c', { gameId: 'g1', takenAt: '2026-12-27T17:00:00.000Z' }),
    );
    expect(step['items']().map(m => m.id)).toEqual(['b', 'a', 'c']);
  });

  it('in a published game the place for new files has the frame (S10.226)', () => {
    const framed = (published: boolean) =>
      setup('g1', false, {}, published).el.querySelector(
        'sfl-media-upload.k-changeable',
      );
    expect(framed(true)).not.toBeNull();
    TestBed.resetTestingModule();
    expect(framed(false)).toBeNull();
  });

  it('without the right to photos nothing can be added', () => {
    const w = setup('g1', true);
    expect(w.el.querySelector<HTMLInputElement>('[type=file]')!.disabled).toBe(
      true,
    );
  });
});
