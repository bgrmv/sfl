import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { By } from '@angular/platform-browser';
import { CdkDropList } from '@angular/cdk/drag-drop';
import { MediaService } from '@entities/media';
import type { MediaDTO, MediaOrderInput } from '@sfl/schemas';
import { type Observable, of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { GameMediaStripComponent } from './game-media-strip.component';

const photo = (id: string, over: Partial<MediaDTO> = {}): MediaDTO => ({
  id,
  kind: 'photo',
  source: 'upload',
  status: 'published',
  caption: '',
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
const numbered = (...ids: string[]) =>
  ids.map((id, i) => photo(id, { place: i + 1 }));

@Component({
  imports: [GameMediaStripComponent],
  template: `
    <sfl-game-media-strip
      gameId="g1"
      [squad]="squad"
      [nameOf]="nameOf"
      [locked]="locked()"
      [(items)]="items"
    />
  `,
})
class HostComponent {
  readonly items = signal<readonly MediaDTO[]>([
    photo('a'),
    photo('b', { kind: 'video', duration: 9 }),
    photo('c', { motion: true, playerIds: ['guest'] }),
  ]);
  readonly locked = signal(false);
  readonly squad = [
    { id: 'p1', label: 'Janis', nickname: 'Falcon' },
    { id: 'p2', label: 'Janis', nickname: 'Viper' },
    { id: 'p3', label: 'Oleg', nickname: 'Bear' },
  ];
  readonly nameOf = () => 'Guest';
}

function setup() {
  const media = {
    order: vi.fn((input: MediaOrderInput): Observable<MediaDTO[]> =>
      of(
        input.ids
          ? numbered(...input.ids)
          : [...input.was].sort().map(id => photo(id)),
      ),
    ),
    update: vi.fn((id: string, input: object): Observable<MediaDTO> =>
      of(photo(id, input)),
    ),
    find: vi.fn((): Observable<MediaDTO[]> => of(numbered('c', 'a', 'b'))),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: MediaService, useValue: media },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
    ],
  });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const find = (text: string) =>
    [...el.querySelectorAll('button')].find(
      b => b.textContent!.trim() === text || b.ariaLabel === text,
    )!;
  const press = (text: string) => {
    find(text).click();
    fixture.detectChanges();
  };
  const order = () => fixture.componentInstance.items().map(m => m.id);
  const tiles = () =>
    [...el.querySelectorAll('.tile')].map(t => t.getAttribute('aria-label'));
  const alert = () => el.querySelector('[role=alert]')?.textContent?.trim();
  return { el, fixture, media, find, press, order, tiles, alert };
}

describe('the strip of the photos of a game (S15.24)', () => {
  it('a dragged photo takes its place at once, the whole order goes with the one before it', () => {
    const w = setup();
    expect(w.tiles()).toEqual(['Photo 1', 'Video 2', 'Photo 3']);
    w.fixture.debugElement
      .query(By.directive(CdkDropList))
      .injector.get(CdkDropList)
      .dropped.emit({ previousIndex: 2, currentIndex: 0 } as never);
    w.fixture.detectChanges();
    expect(w.order()).toEqual(['c', 'a', 'b']);
    expect(w.media.order).toHaveBeenCalledWith({
      gameId: 'g1',
      was: ['a', 'b', 'c'],
      ids: ['c', 'a', 'b'],
    });
  });

  it('the buttons do the same; the ends stay where they are; by time again', () => {
    const w = setup();
    expect(w.find('Order by time again')).toBeUndefined();
    w.press('← Earlier');
    expect(w.media.order).not.toHaveBeenCalled();
    w.press('Later →');
    w.press('Later →');
    expect(w.order()).toEqual(['b', 'c', 'a']);
    expect(w.find('Photo 3').getAttribute('aria-pressed')).toBe('true');
    w.press('Order by time again');
    expect(w.media.order).toHaveBeenLastCalledWith({
      gameId: 'g1',
      was: ['b', 'c', 'a'],
      ids: null,
    });
    expect(w.order()).toEqual(['a', 'b', 'c']);
  });

  it('moves made while a request is on the way go with the next one', () => {
    const w = setup();
    const first = new Subject<MediaDTO[]>();
    w.media.order.mockReturnValueOnce(first);
    w.press('Later →');
    w.press('Later →');
    expect(w.media.order).toHaveBeenCalledTimes(1);
    first.next(numbered('b', 'a', 'c'));
    expect(w.media.order).toHaveBeenLastCalledWith({
      gameId: 'g1',
      was: ['b', 'a', 'c'],
      ids: ['b', 'c', 'a'],
    });
    expect(w.order()).toEqual(['b', 'c', 'a']);
  });

  it('an order somebody else made meanwhile is shown, not wiped', () => {
    const w = setup();
    w.media.order.mockReturnValueOnce(
      throwError(() => ({ status: 409, code: 'CONFLICT', message: 'x' })),
    );
    w.press('Later →');
    expect(w.order()).toEqual(['c', 'a', 'b']);
    expect(w.alert()).toContain('Somebody changed the album');
  });

  it('two of one name are told apart, marks go one after another and lose nothing', () => {
    const w = setup();
    const names = () =>
      [...w.el.querySelectorAll('[data-player]')].map(b =>
        b.textContent!.trim(),
      );
    expect(names()).toEqual(['Janis (Falcon)', 'Janis (Viper)', 'Oleg']);
    const first = new Subject<MediaDTO>();
    w.media.update.mockReturnValueOnce(first);
    w.press('Janis (Viper)');
    w.press('Oleg');
    expect(w.media.update).toHaveBeenCalledTimes(1);
    first.next(photo('a', { playerIds: ['p2'] }));
    first.complete();
    expect(w.media.update.mock.calls).toEqual([
      ['a', { playerIds: ['p2'] }],
      ['a', { playerIds: ['p2', 'p3'] }],
    ]);
    w.press('Oleg');
    expect(w.media.update).toHaveBeenLastCalledWith('a', { playerIds: ['p2'] });
    // Somebody marked before who did not play can be taken off
    w.press('Photo 3');
    expect(names()).toContain('Guest');
    w.press('Guest');
    expect(w.media.update).toHaveBeenLastCalledWith('c', { playerIds: [] });
  });

  it('the preview is chosen among all kinds and keeps its number; a refusal shows what is stored', () => {
    const w = setup();
    const star = () =>
      [...w.el.querySelectorAll('.tile')].findIndex(t =>
        t.querySelector('.is-cover'),
      );
    expect(star()).toBe(0);
    w.press('Video 2');
    w.press('★ Preview of the game');
    expect(w.media.update).toHaveBeenCalledWith('b', { cover: true });
    expect(star()).toBe(1);
    expect(w.order()).toEqual(['a', 'b', 'c']);

    w.media.update.mockReturnValueOnce(throwError(() => new Error('offline')));
    w.media.find.mockReturnValueOnce(
      of([photo('a'), photo('b', { cover: true }), photo('c')]),
    );
    w.press('Photo 3');
    w.press('★ Preview of the game');
    expect(star()).toBe(1);
    expect(w.alert()).toBeTruthy();
  });

  it('a caption is saved, a photo taken out leaves the strip; nothing works while the game is taken', () => {
    const w = setup();
    const box = w.el.querySelector<HTMLInputElement>('input')!;
    box.value = ' Goal ';
    box.dispatchEvent(new Event('change'));
    expect(w.media.update).toHaveBeenCalledWith('a', { caption: 'Goal' });
    w.fixture.detectChanges();
    w.press('Take out of the game');
    expect(w.media.update).toHaveBeenLastCalledWith('a', { gameId: null });
    expect(w.order()).toEqual(['b', 'c']);
    w.fixture.componentInstance.locked.set(true);
    w.fixture.detectChanges();
    expect(
      [...w.el.querySelectorAll<HTMLButtonElement>('.edit button')].every(
        b => b.disabled,
      ),
    ).toBe(true);
  });
});
