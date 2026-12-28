import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MediaService } from '@entities/media';
import type { MediaDTO } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { type Observable, of, Subject } from 'rxjs';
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
  const radios = () => [
    ...el.querySelectorAll<HTMLInputElement>('[type=radio]'),
  ];
  return { el, fixture, media, radios };
}

describe('the photos on the step Review (S15.21)', () => {
  it('shows the album of a draft too, and the choice of the preview', () => {
    const { el, fixture, media, radios } = setup([photo('a'), photo('b')]);
    expect(media.find).toHaveBeenCalledWith(
      expect.objectContaining({ gameId: 'g1', all: true, status: 'published' }),
    );
    expect(el.querySelectorAll('.album button')).toHaveLength(2);
    expect(radios().map(r => r.checked)).toEqual([true, false]);

    radios()[1].click();
    fixture.detectChanges();
    expect(media.update).toHaveBeenCalledWith('b', { cover: true });
    expect(radios().map(r => r.checked)).toEqual([false, true]);
    // The album has the new preview first
    expect(el.querySelector('.album button')?.getAttribute('aria-label')).toBe(
      'Open Photo b',
    );
  });

  it('a refusal is told and the mark goes back', () => {
    const { el, fixture, media, radios } = setup([photo('a'), photo('b')]);
    const answer = new Subject<MediaDTO>();
    media.update.mockReturnValueOnce(answer);
    radios()[1].click();
    fixture.detectChanges();
    answer.error(new Error('offline'));
    fixture.detectChanges();
    expect(el.querySelector('[role=alert]')).not.toBeNull();
    expect(radios().map(r => r.checked)).toEqual([true, false]);
  });

  it('nothing without photos or without the right, one photo needs no choice', () => {
    expect(setup([]).el.querySelector('section')).toBeNull();
    TestBed.resetTestingModule();
    const other = setup([photo('a')], { can: false });
    expect(other.media.find).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    const one = setup([photo('a')]);
    expect(one.el.querySelector('.album')).not.toBeNull();
    expect(one.radios()).toHaveLength(0);
  });

  it('while somebody else edits the game the choice waits', () => {
    const { el } = setup([photo('a'), photo('b')], { locked: true });
    expect(el.querySelector('fieldset')!.disabled).toBe(true);
  });
});
