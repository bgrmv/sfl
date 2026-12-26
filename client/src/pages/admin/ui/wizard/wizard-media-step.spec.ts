import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MediaService } from '@entities/media';
import type { MediaDTO } from '@sfl/schemas';
import { of } from 'rxjs';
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

function setup(gameId: string | null, locked = false) {
  const mediaCount = signal(0);
  const updateGame = vi.fn();
  const w = {
    store: { gameId: signal(gameId), updateGame },
    locked: signal(locked),
    mediaCount,
    rows: signal([{ playerId: 'p1' }, { playerId: 'p2' }]),
    nameOf: (id: string) => ({ p1: 'Falcon', p2: 'Viper' })[id] ?? '',
  };
  const media = {
    find: vi.fn(() => of([photo('a', { gameId, playerIds: ['p1'] })])),
    update: vi.fn((id: string, input: object) =>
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

  it('while somebody else edits the game nothing can be added', () => {
    const w = setup('g1', true);
    expect(w.el.querySelector<HTMLInputElement>('[type=file]')!.disabled).toBe(
      true,
    );
  });
});
