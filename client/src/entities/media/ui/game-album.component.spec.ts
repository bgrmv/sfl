import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { GameCover, MediaDTO } from '@sfl/schemas';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaService } from '../api/media.service';
import { albumOrder, coverOf } from '../lib/album-order';
import { injectCovers } from '../model/inject-covers';
import { GameAlbumComponent } from './game-album.component';
import { GameCoverComponent } from './game-cover.component';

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
const many = (n: number) =>
  Array.from({ length: n }, (_, i) => photo(String(i + 1)));

describe('the preview of a game (S15.21)', () => {
  it('is the chosen one, else the first photo, else a video; it goes first', () => {
    const video = photo('v', { kind: 'video' });
    const [a, b] = many(2);
    expect(coverOf([])).toBeUndefined();
    expect(coverOf([video])).toBe(video);
    expect(coverOf([video, a, b])).toBe(a);
    expect(albumOrder([a, b, video]).map(m => m.id)).toEqual([a.id, 'v', b.id]);
    expect(
      albumOrder([a, b, { ...video, cover: true }]).map(m => m.id),
    ).toEqual(['v', '1', '2']);
  });
});

describe('GameAlbumComponent', () => {
  beforeEach(() => {
    // The test DOM has no modal dialogs
    HTMLDialogElement.prototype.showModal ??= function (
      this: HTMLDialogElement,
    ) {
      this.open = true;
    };
  });

  function setup(media: MediaDTO[]) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(GameAlbumComponent);
    fixture.componentRef.setInput('media', media);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const tiles = () => [
      ...el.querySelectorAll<HTMLButtonElement>('.album button'),
    ];
    const title = () => el.querySelector('dialog')?.ariaLabel?.split(',')[0];
    return { el, fixture, tiles, title };
  }

  it('nothing for an empty album', () => {
    expect(setup([]).el.querySelector('.album')).toBeNull();
  });

  it('five tiles; the last says how many are left and opens the whole album there', () => {
    const { el, fixture, tiles, title } = setup(many(9));
    expect(tiles()).toHaveLength(5);
    expect(tiles()[4].textContent?.trim()).toBe('+5');
    expect(tiles()[4].getAttribute('aria-label')).toBe(
      'Open the whole album, 9',
    );
    tiles()[4].click();
    fixture.detectChanges();
    expect(title()).toBe('Photo 5');
    expect(el.querySelector('dialog')?.textContent).toContain('5 of 9');
  });

  it('a mark says how many players are on a photo; the mouse shows who (S15.29)', () => {
    const { el, fixture, tiles } = setup([
      { ...photo('a'), playerIds: ['p1', 'gone', 'p2'] },
      photo('b'),
    ]);
    fixture.componentRef.setInput(
      'people',
      new Map([
        ['p1', { label: 'Falcon', link: ['/players', 'p1'], letters: 'FA' }],
        ['p2', { label: 'Viper', link: ['/players', 'p2'], letters: 'VI' }],
      ]),
    );
    fixture.detectChanges();
    const marks = tiles().map(t => t.querySelector('.mark')?.textContent);
    expect(marks.map(m => m?.trim())).toEqual(['2', undefined]);
    const host = el.querySelector('sfl-marked-people')!;
    const point = (type: string, pointerType: string) => {
      host.dispatchEvent(Object.assign(new Event(type), { pointerType }));
      fixture.detectChanges();
      return [...host.querySelectorAll('.person')].map(p =>
        p.textContent?.replace(/\s+/g, ' ').trim(),
      );
    };
    // A finger opens the photo itself
    expect(point('pointerenter', 'touch')).toEqual([]);
    expect(point('pointerenter', 'mouse')).toEqual(['FA Falcon', 'VI Viper']);
    expect(point('pointerleave', 'mouse')).toEqual([]);
  });

  it('exactly five need no number', () => {
    expect(setup(many(5)).tiles()[4].textContent?.trim()).toBe('');
  });

  it('a finger turns the photos; a scroll and two fingers do not', () => {
    const { el, fixture, tiles, title } = setup(many(3));
    tiles()[0].click();
    fixture.detectChanges();
    const swipe = (x: number, y = 0, fingers = 1) => {
      const stage = el.querySelector('.stage')!;
      const event = (type: string, props: object) =>
        stage.dispatchEvent(Object.assign(new Event(type), props));
      const start = { clientX: 200, clientY: 200 };
      event('touchstart', { touches: Array(fingers).fill(start) });
      event('touchend', {
        changedTouches: [{ clientX: 200 + x, clientY: 200 + y }],
      });
      fixture.detectChanges();
    };
    swipe(-100);
    expect(title()).toBe('Photo 2');
    swipe(-30);
    swipe(-100, 90);
    swipe(-100, 0, 2);
    expect(title()).toBe('Photo 2');
    swipe(100);
    expect(title()).toBe('Photo 1');
  });
});

describe('GameCoverComponent', () => {
  it('tells how many photos and videos the album has', () => {
    const fixture = TestBed.createComponent(GameCoverComponent);
    const cover: GameCover = {
      gameId: 'g1',
      photos: 3,
      videos: 0,
      cover: photo('a'),
    };
    fixture.componentRef.setInput('cover', cover);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('3 photos');
    expect(el.textContent).not.toContain('video');
    fixture.componentRef.setInput('cover', { ...cover, photos: 0, videos: 1 });
    fixture.detectChanges();
    expect(el.textContent).toContain('1 video');
    expect(el.textContent).not.toContain('photo');
  });
});

describe('injectCovers', () => {
  function setup(covers: (ids: readonly string[]) => unknown) {
    const ask = vi.fn(covers);
    TestBed.configureTestingModule({
      providers: [{ provide: MediaService, useValue: { covers: ask } }],
    });
    const ids = signal<string[]>([]);
    const got = TestBed.runInInjectionContext(() => injectCovers(ids));
    const show = (...list: string[]) => {
      ids.set(list);
      TestBed.tick();
    };
    return { ask, got, show };
  }
  const answer = (ids: readonly string[]) =>
    of(
      ids.map(gameId => ({ gameId, photos: 1, videos: 0, cover: photo('a') })),
    );

  it('asks for each game once, for nothing without games', () => {
    const { ask, got, show } = setup(answer);
    TestBed.tick();
    expect(ask).not.toHaveBeenCalled();
    show('g1', 'g2');
    show('g1', 'g2', 'g3');
    expect(ask.mock.calls).toEqual([
      [['g1', 'g2'], false],
      [['g3'], false],
    ]);
    expect([...got().keys()]).toEqual(['g1', 'g2', 'g3']);
  });

  it('a failed answer leaves the page without pictures, the next one works', () => {
    let fail = true;
    const { got, show } = setup(ids =>
      fail ? throwError(() => new Error('offline')) : answer(ids),
    );
    show('g1');
    expect(got().size).toBe(0);
    fail = false;
    show('g1', 'g2');
    expect([...got().keys()]).toEqual(['g2']);
  });
});
