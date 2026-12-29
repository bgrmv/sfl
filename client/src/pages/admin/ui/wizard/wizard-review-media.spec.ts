import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MediaService } from '@entities/media';
import type { MediaDTO } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { type Observable, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { WizardState } from '../../model/wizard.state';
import { WizardReviewMediaComponent } from './wizard-review-media';

const photo = (id: string, over: Partial<MediaDTO> = {}): MediaDTO => ({
  id,
  kind: 'photo',
  source: 'upload',
  status: 'published',
  caption: `Photo ${id}`,
  season: 2026,
  takenAt: null,
  gameId: 'g1',
  playerIds: [],
  tagIds: [],
  variants: [{ size: 320, width: 320, height: 240 }],
  videoId: null,
  createdAt: null,
  ...over,
});

function setup(items: MediaDTO[], { can = true, locked = false } = {}) {
  const media = {
    find: vi.fn(() => of(items)),
    update: vi.fn((id: string, input: object): Observable<MediaDTO> =>
      of(photo(id, input)),
    ),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: WizardState,
        useValue: {
          store: { gameId: signal('g1') },
          mediaLocked: signal(locked),
          everybodyToMark: signal([]),
          squadToMark: signal([]),
          nameOf: () => '',
        },
      },
      { provide: AuthService, useValue: { can: () => can } },
    ],
  });
  TestBed.overrideComponent(WizardReviewMediaComponent, {
    set: { providers: [{ provide: MediaService, useValue: media }] },
  });
  const fixture = TestBed.createComponent(WizardReviewMediaComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const press = (name: string) => {
    [...el.querySelectorAll('button')]
      .find(b => b.ariaLabel === name || b.textContent!.trim() === name)!
      .click();
    fixture.detectChanges();
  };
  const album = () =>
    [...el.querySelectorAll('.album button')].map(b => b.ariaLabel);
  return { el, fixture, media, press, album };
}

describe('the photos on the step Review (S15.21)', () => {
  it('shows the album of a draft as visitors will see it, and the strip with the hidden ones too', () => {
    const w = setup([photo('a'), photo('b'), photo('c', { status: 'hidden' })]);
    expect(w.media.find).toHaveBeenCalledWith({
      gameId: 'g1',
      all: true,
      sort: 'old',
      limit: 200,
    });
    expect(w.album()).toHaveLength(2);
    expect(w.el.querySelectorAll('.tile')).toHaveLength(3);
    w.press('Photo 2, Photo b');
    w.press('★ Preview of the game');
    expect(w.media.update).toHaveBeenCalledWith('b', { cover: true });
    // The album has the new preview first
    expect(w.album()[0]).toContain('Photo b');
  });

  it('nothing without photos or without the right', () => {
    expect(setup([]).el.querySelector('section')).toBeNull();
    TestBed.resetTestingModule();
    const other = setup([photo('a')], { can: false });
    expect(other.media.find).not.toHaveBeenCalled();
  });

  it('while somebody else edits the game the choice waits', () => {
    const { el } = setup([photo('a'), photo('b')], { locked: true });
    expect(el.querySelector<HTMLButtonElement>('.edit button')!.disabled).toBe(
      true,
    );
  });
});
