import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { By } from '@angular/platform-browser';
import { CdkDropList } from '@angular/cdk/drag-drop';
import { MediaService } from '@entities/media';
import { TagsService } from '@entities/tag';
import type { MediaDTO, MediaOrderInput, TagDTO } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureService, SelectComponent } from '@shared/ui/kit';
import { type Observable, of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { FromWorker } from '../lib/video-compress/messages';
import { VideoCompressor } from '../lib/video-compress/video-compressor';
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
const tag = (label: string) =>
  ({
    id: `t-${label}`,
    label,
    slug: label.toLowerCase(),
    aliases: [],
    counts: { games: 0, players: 0, media: 1 },
  }) as unknown as TagDTO;
const numbered = (...ids: string[]) =>
  ids.map((id, i) => photo(id, { place: i + 1 }));

@Component({
  imports: [GameMediaStripComponent],
  template: `
    <sfl-game-media-strip
      gameId="g1"
      [squad]="squad"
      [everybody]="everybody"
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
  readonly everybody = [
    { id: 'p3', label: 'Oleg' },
    { id: 'p9', label: 'Peter', traits: ['active'] },
    { id: 'p8', label: 'Rare Paul' },
  ];
  readonly nameOf = () => 'Guest';
}

function setup(canTag = true) {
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
    original: vi.fn(() => of(new Blob(['video']))),
    addMotion: vi.fn<(id: string, motion: Blob) => Observable<MediaDTO>>(id =>
      of(photo(id, { kind: 'video', motion: true })),
    ),
    find: vi.fn((): Observable<MediaDTO[]> => of(numbered('c', 'a', 'b'))),
  };
  const tags = {
    list: vi.fn(() => of([tag('rain')])),
    put: vi.fn(
      (_kind: string, _id: string, labels: string[]): Observable<TagDTO[]> =>
        of(labels.map(tag)),
    ),
  };
  const done = (motion: Blob | null) =>
    ({ done: { motion } }) as unknown as FromWorker;
  const run = vi.fn<(file: Blob, transcode: string) => Observable<FromWorker>>(
    () => of(done(new Blob(['moves']))),
  );
  TestBed.configureTestingModule({
    providers: [
      { provide: VideoCompressor, useValue: { run } },
      { provide: TagsService, useValue: tags },
      { provide: AuthService, useValue: { can: () => canTag } },
      { provide: FeatureService, useValue: { isOn: () => true } },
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
  return {
    run,
    done,
    tags,
    el,
    fixture,
    media,
    find,
    press,
    order,
    tiles,
    alert,
  };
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

  it('the buttons do the same; the ends stay where they are', () => {
    const w = setup();
    w.press('← Earlier');
    expect(w.media.order).not.toHaveBeenCalled();
    w.press('Later →');
    w.press('Later →');
    expect(w.order()).toEqual(['b', 'c', 'a']);
    expect(w.find('Photo 3').getAttribute('aria-pressed')).toBe('true');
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
  });

  it('anybody of the league is found by name; who played stays a button (S15.27)', () => {
    const w = setup();
    w.press('Oleg');
    const select = w.fixture.debugElement.query(By.directive(SelectComponent))
      .componentInstance as SelectComponent;
    // Only who played lately, until the chip is off
    const shown = () => {
      w.fixture.detectChanges();
      return [...w.el.querySelectorAll('.others [role=option] .label')].map(o =>
        o.textContent!.trim(),
      );
    };
    const search = w.el.querySelector<HTMLInputElement>('.others input')!;
    search.dispatchEvent(new Event('focus'));
    expect(shown()).toEqual(['Peter']);
    w.press('Active');
    expect(shown()).toEqual(['Peter', 'Rare Paul']);
    select.values.set(['p9']);
    w.fixture.detectChanges();
    expect(w.media.update).toHaveBeenLastCalledWith('a', {
      playerIds: ['p3', 'p9'],
    });
    expect(select.values()).toEqual(['p9']);
    // Marked before and not in the lists: can still be taken off
    w.press('Photo 3');
    expect(select.options().map(o => o.label)).toEqual([
      'Peter',
      'Rare Paul',
      'Guest',
    ]);
    select.values.set([]);
    expect(w.media.update).toHaveBeenLastCalledWith('c', { playerIds: [] });
  });

  it('tags are put on the photo one list after another, a refusal takes them back (S15.27)', () => {
    const w = setup();
    const chips = () =>
      [...w.el.querySelectorAll('sfl-tag-input .chip')].map(c =>
        c.firstChild!.textContent!.trim(),
      );
    const put = (text: string) => {
      const box = w.el.querySelector<HTMLInputElement>('sfl-tag-input input')!;
      box.value = text;
      box.dispatchEvent(new Event('input'));
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      w.fixture.detectChanges();
    };
    const first = new Subject<TagDTO[]>();
    w.tags.put.mockReturnValueOnce(first);
    put('Rain');
    put('fog');
    expect(chips()).toEqual(['#rain', '#fog']);
    expect(w.tags.put).toHaveBeenCalledTimes(1);
    first.next([tag('rain')]);
    first.complete();
    w.fixture.detectChanges();
    expect(w.tags.put).toHaveBeenLastCalledWith('media', 'a', ['rain', 'fog']);
    expect(chips()).toEqual(['#rain', '#fog']);
    expect(w.fixture.componentInstance.items()[0].tagIds).toEqual([
      't-rain',
      't-fog',
    ]);

    w.tags.put.mockReturnValueOnce(throwError(() => new Error('offline')));
    put('snow');
    expect(chips()).toEqual(['#rain', '#fog']);
    expect(w.alert()).toBeTruthy();
  });

  it('a moving preview plays in the strip; a video without one says so and gets it here (S15.28)', async () => {
    const w = setup();
    const moving = () =>
      [...w.el.querySelectorAll('li')].map(
        li => !!li.querySelector('sfl-moving-preview'),
      );
    const words = () => w.el.querySelector('[data-motion]')?.textContent ?? '';
    const make = async () => {
      w.press('Make a moving preview');
      await new Promise(resolve => setTimeout(resolve));
      w.fixture.detectChanges();
    };
    expect(moving()).toEqual([false, false, true]);
    expect(words()).toBe('');
    w.press('Video 2');
    expect(words()).toContain('No moving preview');

    w.run.mockReturnValueOnce(of({ problem: 'codec' }));
    await make();
    expect(w.alert()).toContain('this browser cannot read it');
    w.run.mockReturnValueOnce(of(w.done(null)));
    await make();
    expect(w.alert()).toContain('Chrome or Edge');
    expect(w.media.addMotion).not.toHaveBeenCalled();

    await make();
    expect(w.alert()).toBeUndefined();
    // Only its pictures: the video itself is not compressed again
    expect(w.run).toHaveBeenLastCalledWith(expect.any(Blob), 'never');
    expect(w.media.addMotion).toHaveBeenCalledWith('b', expect.any(Blob));
    expect(moving()).toEqual([false, true, true]);
    expect(words()).toContain('It has a moving preview');
  });

  it('the two tags of its own are written under the photo, they follow the game (S15.34)', () => {
    const w = setup();
    const own = () =>
      w.el
        .querySelector('[data-own-tags]')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim();
    const of = (number: number) => {
      w.fixture.componentInstance.items.update(list =>
        list.map(m => ({ ...m, gameNumber: number })),
      );
      w.fixture.detectChanges();
      return own();
    };
    expect(of(3)).toContain('#S25/26 #S25/26-3');
    expect(of(4)).toContain('#S25/26 #S25/26-4');
  });

  it('who may not keep tags does not see the field', () => {
    const w = setup(false);
    expect(w.el.querySelector('sfl-tag-input')).toBeNull();
    expect(w.tags.list).not.toHaveBeenCalled();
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
    const box = w.el.querySelector<HTMLInputElement>('[id$=-caption]')!;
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
