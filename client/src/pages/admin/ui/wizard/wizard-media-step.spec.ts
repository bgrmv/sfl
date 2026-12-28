import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MediaService } from '@entities/media';
import type { MediaDTO } from '@sfl/schemas';
import { type Observable, of, Subject } from 'rxjs';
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
) {
  const mediaCount = signal(0);
  const updateGame = vi.fn();
  const w = {
    store: { gameId: signal(gameId), updateGame },
    mediaLocked: signal(locked),
    mediaCount,
    rows: signal([{ playerId: 'p1' }, { playerId: 'p2' }]),
    nameOf: (id: string) => ({ p1: 'Falcon', p2: 'Viper' })[id] ?? '',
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
    const box = w.el.querySelector<HTMLInputElement>('[role=combobox]')!;
    box.click();
    w.fixture.detectChanges();
    const options = [...w.el.querySelectorAll<HTMLElement>('[role=option]')];
    expect(options.map(o => o.textContent?.trim())).toEqual(['Viper']);
    options[0].click();
    expect(w.media.update).toHaveBeenCalledWith('a', {
      playerIds: ['p1', 'p2'],
    });
    w.fixture.detectChanges();
    w.click('Take Falcon off');
    expect(w.media.update).toHaveBeenLastCalledWith('a', { playerIds: ['p2'] });
  });

  it('taking out leaves the photo in the album without the game', () => {
    const w = setup('g1');
    w.click('Take out of the game, photo 1');
    expect(w.media.update).toHaveBeenCalledWith('a', { gameId: null });
    expect(w.mediaCount()).toBe(0);
  });

  it('one preview: the first photo until another is chosen; a refusal puts the mark back', () => {
    const w = setup('g1');
    w.fixture.componentInstance['items'].set([
      photo('a', { gameId: 'g1' }),
      photo('b', { gameId: 'g1' }),
      photo('c', { gameId: 'g1', status: 'hidden' }),
    ]);
    w.fixture.detectChanges();
    const marks = () =>
      [...w.el.querySelectorAll<HTMLInputElement>('[type=radio]')].map(
        r => r.checked,
      );
    // A hidden photo cannot be the preview
    expect(marks()).toEqual([true, false]);
    const press = () => {
      w.el.querySelectorAll<HTMLInputElement>('[type=radio]')[1].click();
      w.fixture.detectChanges();
    };
    const answer = new Subject<MediaDTO>();
    w.media.update.mockReturnValueOnce(answer);
    press();
    expect(w.media.update).toHaveBeenCalledWith('b', { cover: true });
    answer.error(new Error('offline'));
    w.fixture.detectChanges();
    expect(marks()).toEqual([true, false]);
    expect(w.el.querySelector('[role=alert]')).not.toBeNull();
    press();
    expect(marks()).toEqual([false, true]);
  });

  it('while somebody else edits the game nothing can be added', () => {
    const w = setup('g1', true);
    expect(w.el.querySelector<HTMLInputElement>('[type=file]')!.disabled).toBe(
      true,
    );
  });
});
