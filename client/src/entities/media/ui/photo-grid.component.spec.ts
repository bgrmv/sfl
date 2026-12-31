import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { MediaDTO } from '@sfl/schemas';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PhotoGridComponent } from './photo-grid.component';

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

function setup(photos: MediaDTO[], inputs: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(PhotoGridComponent);
  fixture.componentRef.setInput('photos', photos);
  for (const [k, v] of Object.entries(inputs))
    fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = (name: string) => {
    [...el.querySelectorAll('button')]
      .find(
        b =>
          `${b.getAttribute('aria-label')},`.startsWith(`${name},`) ||
          b.textContent?.trim() === name,
      )!
      .click();
    fixture.detectChanges();
  };
  const title = () => el.querySelector('dialog')?.ariaLabel?.split(',')[0];
  return { el, fixture, click, title };
}

describe('PhotoGridComponent and the viewer', () => {
  beforeEach(() => {
    // The test DOM has no modal dialogs
    HTMLDialogElement.prototype.showModal ??= function (
      this: HTMLDialogElement,
    ) {
      this.open = true;
    };
  });

  it('keeps the place of a photo and offers every copy', () => {
    const { el } = setup([photo('a')]);
    const img = el.querySelector('img')!;
    expect(img.getAttribute('srcset')).toMatch(
      /\/media\/a\/file\?size=320 320w$/,
    );
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.alt).toBe('Photo a');
  });

  it('goes through the photos by buttons and arrows and stops at the ends', () => {
    const { el, fixture, click, title } = setup([photo('a'), photo('b')]);
    click('Open Photo a');
    expect(title()).toBe('Photo a');
    click('Next');
    expect(title()).toBe('Photo b');
    const key = (name: string) => {
      el.querySelector('dialog')!.dispatchEvent(
        new KeyboardEvent('keydown', { key: name, bubbles: true }),
      );
      fixture.detectChanges();
    };
    key('ArrowRight');
    expect(title()).toBe('Photo b');
    key('ArrowLeft');
    expect(title()).toBe('Photo a');
  });

  it('names the players and the tags the page knows', () => {
    const { el, click } = setup(
      [photo('a', { playerIds: ['p1', 'gone'], tagIds: ['t1'] })],
      {
        people: new Map([
          ['p1', { label: 'Falcon', link: ['/players', 'p1'] }],
        ]),
        tags: new Map([['t1', { label: 'rain', link: ['/tags', 'rain'] }]]),
      },
    );
    click('Open Photo a');
    const people = el.querySelectorAll('[data-viewer-people] a');
    expect(people).toHaveLength(1);
    expect(people[0].getAttribute('href')).toBe('/players/p1');
    expect(
      [...el.querySelectorAll('[data-viewer-tags] a')].map(a =>
        a.textContent?.trim(),
      ),
    ).toEqual(['#S25/26', '#rain']);
  });

  it('the window has no title: the caption is the words of the picture; the strip tells a video from a photo (S15.29)', () => {
    const { el, click } = setup(
      [
        photo('a', { playerIds: ['p1'] }),
        photo('b', { kind: 'video', source: 'upload' }),
      ],
      {
        people: new Map([
          ['p1', { label: 'Falcon', link: ['/players', 'p1'], letters: 'FA' }],
        ]),
      },
    );
    expect(el.textContent).not.toContain('Photo a');
    click('Open Photo a');
    const dialog = el.querySelector('dialog')!;
    expect(dialog.textContent).not.toContain('Photo a');
    expect(dialog.querySelector('img.shown')?.getAttribute('alt')).toContain(
      'Photo a',
    );
    expect(dialog.querySelector('.people sfl-avatar')?.textContent).toContain(
      'FA',
    );
    const kinds = [...dialog.querySelectorAll('.strip sfl-icon')];
    expect(new Set(kinds.map(k => k.innerHTML)).size).toBe(2);
    click('Next');
    expect(dialog.querySelector('.side')?.textContent).toContain(
      'Nobody is marked',
    );
    // The last thing in the window is the way out
    expect(
      [...dialog.querySelectorAll('button')].at(-1)?.textContent,
    ).toContain('Close');
  });

  it('every file has two tags of its own, the season and the game, each a link to all of them (S15.34)', () => {
    const { el, click } = setup([
      photo('a', { gameId: 'g1', gameNumber: 43 }),
      photo('b', { season: null, caption: '' }),
    ]);
    const words = [...el.querySelectorAll('figure')].map(
      f =>
        f.querySelector('figcaption')?.textContent?.replace(/\s+/g, ' ') ?? '',
    );
    expect(words[0].trim()).toBe('#S25/26 #S25/26-43');
    expect(words[1]).toBe('');
    click('Open Photo a');
    expect(
      [...el.querySelectorAll('[data-viewer-tags] a')].map(a => [
        a.textContent?.trim(),
        a.getAttribute('href'),
      ]),
    ).toEqual([
      ['#S25/26', '/tags/s25-26'],
      ['#S25/26-43', '/tags/s25-26-43'],
    ]);
  });

  it('a click beside the window closes it, a click inside does not (S15.29)', () => {
    const { el, click } = setup([photo('a')]);
    click('Open Photo a');
    const dialog = el.querySelector('dialog')!;
    const close = vi.fn();
    dialog.close = close;
    dialog
      .querySelector('.stage')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(close).not.toHaveBeenCalled();
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(close).toHaveBeenCalledOnce();
  });

  it('YouTube is not on the page until the player is opened', () => {
    const { el, click } = setup([
      photo('v', {
        kind: 'video',
        source: 'youtube',
        videoId: 'dQw4w9WgXcQ',
      }),
    ]);
    click('Open Photo v');
    expect(el.querySelector('iframe')).toBeNull();
    // The picture itself starts it; the way out to YouTube is a link apart
    expect(el.querySelector<HTMLAnchorElement>('a[target=_blank]')?.href).toBe(
      'https://youtu.be/dQw4w9WgXcQ',
    );
    click('Play Photo v');
    expect(el.querySelector('iframe')?.src).toContain(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    );
  });

  it('a video of this site loads nothing before a press; its slider and arrows do not turn the page (S15.20)', () => {
    const { el, click, title } = setup([
      photo('v', { kind: 'video', source: 'upload', duration: 75 }),
      photo('b'),
    ]);
    expect(el.querySelector('.video')?.textContent).toContain('1:15');
    click('Open Photo v');
    const video = el.querySelector('video')!;
    expect(video.getAttribute('preload')).toBe('none');
    expect(video.hasAttribute('playsinline')).toBe(true);
    expect(video.getAttribute('src')).toMatch(/\/media\/v\/video$/);
    expect(video.getAttribute('poster')).toContain('/media/v/file');
    // The server names the file: it knows whether it is an MP4 or a WebM
    expect(el.querySelector('[download]')?.getAttribute('download')).toBe('');
    video.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    expect(title()).toBe('Photo v');
  });

  it('says it when the browser cannot play a video (S15.23)', () => {
    const { el, fixture, click } = setup([
      photo('v', { kind: 'video', source: 'upload' }),
      photo('b'),
    ]);
    click('Open Photo v');
    expect(el.querySelector('[role=alert]')).toBeNull();
    el.querySelector('video')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(el.querySelector('[role=alert]')?.textContent).toContain(
      'cannot play',
    );
    click('Next');
    expect(el.querySelector('[role=alert]')).toBeNull();
  });

  it('a photo that moves is marked, moves when asked and stops (S15.23)', () => {
    const { el, click } = setup([photo('g', { motion: true }), photo('b')]);
    expect(el.querySelector('.video')?.textContent).toBe('GIF');
    click('Open Photo g');
    const src = () => el.querySelector('.stage img.shown')!.getAttribute('src');
    expect(src()).toContain('/media/g/file');
    click('Play Photo g');
    expect(src()).toMatch(/\/media\/g\/motion$/);
    click('Stop');
    expect(src()).toContain('/media/g/file');
  });

  it('a link to one photo opens it', () => {
    expect(setup([photo('a'), photo('b')], { open: 'b' }).title()).toBe(
      'Photo b',
    );
    TestBed.resetTestingModule();
    expect(setup([photo('a')], { open: 'zz' }).title()).toBeUndefined();
  });
});
