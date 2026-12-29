import { TestBed } from '@angular/core/testing';
import { MediaService } from '@entities/media';
import type { MediaDTO } from '@sfl/schemas';
import { FeatureService } from '@shared/ui/kit';
import {
  finalize,
  NEVER,
  type Observable,
  of,
  Subject,
  throwError,
} from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { FromWorker, Transcode } from '../lib/video-compress/messages';
import { VideoCompressor } from '../lib/video-compress/video-compressor';
import { MediaUploadComponent } from './media-upload.component';

const file = (name: string, size = 1) => {
  const f = new File(['x'], name, { type: 'image/jpeg' });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};
const refused = (message: string) =>
  throwError(() => ({ status: 400, code: 'BAD_REQUEST', message }));

function setup(
  upload = vi.fn(),
  addYoutube = vi.fn(),
  uploadVideo = vi.fn(),
  run?: (file: File, transcode?: Transcode) => Observable<FromWorker>,
) {
  TestBed.configureTestingModule({
    providers: [
      { provide: VideoCompressor, useValue: { run } },
      {
        provide: FeatureService,
        useValue: {
          isOn: (flag: string) => flag !== 'FF_ADMIN_MEDIA_COMPRESS' || !!run,
        },
      },
    ],
  });
  TestBed.overrideComponent(MediaUploadComponent, {
    set: {
      providers: [
        {
          provide: MediaService,
          useValue: { upload, addYoutube, uploadVideo },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(MediaUploadComponent);
  fixture.componentRef.setInput('fields', { gameId: 'g1' });
  const added: Partial<MediaDTO>[] = [];
  fixture.componentInstance.added.subscribe(m => added.push(m));
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const pick = async (files: File[]) => {
    const box = el.querySelector<HTMLInputElement>('[type=file]')!;
    Object.defineProperty(box, 'files', { value: files, configurable: true });
    box.dispatchEvent(new Event('change'));
    await settle();
  };
  const rows = () =>
    [...el.querySelectorAll('li .line')].map(li =>
      li.textContent!.replace(/\s+/g, ' ').trim(),
    );
  return {
    el,
    fixture,
    added,
    pick,
    rows,
    settle,
    upload,
    addYoutube,
    uploadVideo,
  };
}

const urls = { made: 0, open: new Set<string>() };
URL.createObjectURL = () => {
  const url = `blob:${++urls.made}`;
  urls.open.add(url);
  return url;
};
URL.revokeObjectURL = url => void urls.open.delete(url);

describe('MediaUploadComponent', () => {
  it('sends the files one by one with the same links; a bad one does not stop the rest', async () => {
    let now = 0;
    const upload = vi
      .fn()
      .mockImplementationOnce(() => (now++, of({ id: 'a' })))
      .mockReturnValueOnce(refused('The photo is damaged and cannot be read'))
      .mockReturnValueOnce(of({ id: 'c', duplicate: true }));
    const w = setup(upload);
    await w.pick([file('a.jpg'), file('b.jpg'), file('c.jpg')]);

    expect(now).toBe(1);
    expect(upload.mock.calls.every(c => c[1].gameId === 'g1')).toBe(true);
    expect(w.rows()[0]).toBe('a.jpg: added');
    expect(w.rows()[1]).toMatch(/^b\.jpg: not added — /);
    expect(w.rows()[2]).toBe('c.jpg: already in the album');
    expect(w.added.map(m => m.id)).toEqual(['a', 'c']);
    expect(w.el.textContent).toContain('3 of 3 done');
  });

  it('too large and HEIC files are refused here, with the reason; the failed go again', async () => {
    const w = setup(vi.fn(() => of({ id: 'x' })));
    await w.pick([file('big.jpg', 21 * 1024 * 1024), file('IMG_1.HEIC')]);
    expect(w.upload).not.toHaveBeenCalled();
    expect(w.rows()).toEqual([
      'big.jpg: not added — over 20 MB',
      'IMG_1.HEIC: not added — HEIC of an iPhone cannot be read: save it as JPEG',
    ]);
    expect(w.el.textContent).toContain('Try the failed ones again');
  });

  it('a video goes with the picture of its name; other pictures are photos (S15.20)', async () => {
    const answer = new Subject<{ id: string }>();
    const uploadVideo = vi.fn<(...sent: unknown[]) => typeof answer>(
      () => answer,
    );
    const w = setup(
      vi.fn(() => of({ id: 'p' })),
      vi.fn(),
      uploadVideo,
    );
    const [cover, video, photo, motion] = [
      'Goal.jpg',
      'goal.mp4',
      'team.jpg',
      'goal.webp',
    ].map(n => file(n));
    await w.pick([cover, video, photo, motion]);
    expect(uploadVideo.mock.calls[0].slice(0, 3)).toEqual([
      video,
      { cover, motion },
      { gameId: 'g1' },
    ]);
    (uploadVideo.mock.calls[0][3] as (share: number) => void)(0.427);
    w.fixture.detectChanges();
    expect(w.rows()[0]).toContain('goal.mp4: uploading… 42%');

    answer.next({ id: 'v' });
    answer.complete();
    await vi.waitFor(() => {
      w.fixture.detectChanges();
      expect(w.rows()).toEqual(['goal.mp4: added', 'team.jpg: added']);
    });
    expect(w.upload).toHaveBeenCalledTimes(1);
  });

  it('takes what the script of the league makes: a WebM and its preview of the same date (S15.23)', async () => {
    const uploadVideo = vi.fn<(...sent: unknown[]) => unknown>(() =>
      of({ id: 'v' }),
    );
    const w = setup(
      vi.fn(() => of({ id: 'p' })),
      vi.fn(),
      uploadVideo as never,
    );
    const [video, motion, photo, gif, heavy] = [
      'video-2026-12-27_20-14-15.webm',
      'preview-2026-12-27_20-14-15.webp',
      'photo-2026-12-27_20-14-15.webp',
      'goal.gif',
    ]
      .map(n => file(n))
      .concat(file('long.gif', 11 * 1024 * 1024));
    await w.pick([video, motion, photo, gif, heavy]);
    expect(uploadVideo.mock.calls).toHaveLength(1);
    expect(uploadVideo.mock.calls[0].slice(0, 2)).toEqual([
      video,
      { cover: null, motion },
    ]);
    expect(w.upload.mock.calls.map(c => c[0])).toEqual([photo, gif]);
    expect(w.rows().at(-1)).toContain('over 10 MB');
  });

  it('a video straight from a phone and one over the limit are not sent, a failed one keeps its picture', async () => {
    const uploadVideo = vi.fn<
      (...sent: unknown[]) => ReturnType<typeof refused>
    >(() => refused('No place'));
    const w = setup(vi.fn(), vi.fn(), uploadVideo);
    const cover = file('a.jpg');
    await w.pick([
      file('IMG_1.MOV'),
      file('long.mp4', 251 * 1024 * 1024),
      file('a.mp4'),
      cover,
    ]);
    expect(w.rows()[0]).toContain('compress it to WebM or MP4');
    expect(w.rows()[1]).toContain('over 250 MB');
    expect(uploadVideo).toHaveBeenCalledTimes(1);
    [...w.el.querySelectorAll('button')]
      .find(b => b.textContent!.includes('Try the failed'))!
      .click();
    await w.settle();
    expect(uploadVideo.mock.calls[1][1]).toEqual({ cover, motion: null });
  });

  describe('compressing in the browser (S15.25)', () => {
    const blob = (type: string) => new Blob(['x'], { type });
    const done = (video: Blob | null, sound = 'kept') =>
      ({
        done: {
          video,
          cover: blob('image/jpeg'),
          motion: blob('image/webp'),
          about: { sound, seconds: 36.3, to: '1280x720', hdr: false },
        },
      }) as FromWorker;
    const webm = blob('video/webm');
    const sentNames = (call: unknown[]) => {
      const { cover, motion } = call[1] as Record<string, File>;
      return [call[0] as File, cover, motion].map(f => f?.name);
    };
    const button = (el: HTMLElement, label: string) =>
      el.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);

    it('a video of a phone is compressed, then sent with its pictures; one at a time', async () => {
      const first = new Subject<FromWorker>();
      const run = vi
        .fn()
        .mockReturnValueOnce(first)
        .mockReturnValueOnce(of(done(webm)));
      const uploadVideo = vi.fn(() => of({ id: 'v' }));
      const w = setup(vi.fn(), vi.fn(), uploadVideo as never, run);
      await w.pick([file('IMG_1.MOV'), file('VID_20261220_203000.mp4')]);
      first.next({ share: 0.317 });
      w.fixture.detectChanges();
      expect(w.rows()[0]).toContain('IMG_1.MOV: compressing… 31%');
      expect(w.rows()[1]).toContain('waits');
      expect(run).toHaveBeenCalledTimes(1);

      first.next(done(webm));
      first.complete();
      await vi.waitFor(() => {
        w.fixture.detectChanges();
        expect(w.rows()).toEqual([
          'IMG_1.MOV: added',
          'VID_20261220_203000.mp4: added',
        ]);
      });
      const calls = uploadVideo.mock.calls as unknown[][];
      expect(sentNames(calls[0])).toEqual([
        'IMG_1.webm',
        'IMG_1.jpg',
        'IMG_1.webp',
      ]);
      expect(sentNames(calls[1])[0]).toBe('VID_20261220_203000.webm');
    });

    it('shows the picture and what became of the video; both can be watched, and nothing is left in memory', async () => {
      const w = setup(
        vi.fn(),
        vi.fn(),
        vi.fn(() => of({ id: 'v' })) as never,
        () => of(done(webm)),
      );
      await w.pick([file('a.mov', 14.9 * 1024 * 1024)]);
      await w.settle();
      expect(w.el.querySelector('.facts')!.textContent).toBe(
        '14.9 MB → 0.0 MB · 0:36 · 1280×720 · with sound',
      );
      expect(w.el.querySelector<HTMLImageElement>('li img')!.src).toMatch(
        /^blob:/,
      );
      expect(w.el.querySelector('video')).toBeNull();
      button(w.el, 'Before and after: a.mov')!.click();
      await w.settle();
      expect(
        [...w.el.querySelectorAll('figcaption')].map(c => c.textContent),
      ).toEqual(['Before', 'After', 'Moving preview']);
      expect(urls.open.size).toBe(4);
      button(w.el, 'Before and after: a.mov')!.click();
      await w.settle();
      expect(w.el.querySelector('video')).toBeNull();
      expect(urls.open.size).toBe(1);
      w.fixture.destroy();
      expect(urls.open.size).toBe(0);
    });

    it('what the script made is not touched; a light file goes as it is, and compressed if the site refuses it', async () => {
      const run = vi.fn((_: File, transcode?: Transcode) =>
        of(done(transcode === 'always' ? webm : null)),
      );
      const uploadVideo = vi
        .fn()
        .mockReturnValueOnce(of({ id: 'a' }))
        .mockReturnValueOnce(refused('No sound of this kind'))
        .mockReturnValueOnce(of({ id: 'b' }));
      const w = setup(vi.fn(), vi.fn(), uploadVideo, run);
      const chat = file('chat.mp4');
      await w.pick([file('goal.webm'), file('goal.webp'), chat]);
      expect(run.mock.calls.map(c => [c[0].name, c[1]])).toEqual([
        ['chat.mp4', 'auto'],
        ['chat.mp4', 'always'],
      ]);
      expect(uploadVideo.mock.calls[1][0]).toBe(chat);
      expect(uploadVideo.mock.calls[2][0].name).toBe('chat.webm');
      expect(w.rows()).toEqual(['goal.webm: added', 'chat.mp4: added']);
    });

    it('a cancelled one stops and the next begins; leaving meanwhile is asked about', async () => {
      let stopped = 0;
      const endless = NEVER.pipe(finalize(() => stopped++));
      const run = vi
        .fn()
        .mockReturnValueOnce(endless)
        .mockReturnValueOnce(endless);
      const w = setup(vi.fn(), vi.fn(), vi.fn(), run);
      await w.pick([file('a.mov'), file('b.mov'), file('c.mov')]);
      const leave = () => {
        const event = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      };
      expect(leave()).toBe(true);
      button(w.el, 'Cancel b.mov')!.click();
      button(w.el, 'Cancel a.mov')!.click();
      await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(2));
      expect(run.mock.calls[1][0].name).toBe('c.mov');
      expect(stopped).toBe(1);
      w.fixture.detectChanges();
      expect(w.rows()[0]).toBe('a.mov: cancelled');
      expect(button(w.el, 'Cancel a.mov')).toBeNull();

      w.fixture.destroy();
      expect(stopped).toBe(2);
      await vi.waitFor(() => expect(leave()).toBe(false));
      expect(w.uploadVideo).not.toHaveBeenCalled();
    });

    it.each([
      [{ problem: 'codec' } as FromWorker, 'this browser cannot read it'],
      [{ problem: 'absent' } as FromWorker, 'try Chrome or Edge'],
      [{ problem: 'broken' } as FromWorker, 'broke off'],
      [done(webm, 'lost'), 'cannot read its sound'],
    ])(
      'a failure is told in words and nothing is sent: %#',
      async (m, text) => {
        const w = setup(vi.fn(), vi.fn(), vi.fn(), () => of(m));
        await w.pick([file('a.mov')]);
        expect(w.rows()[0]).toContain(`not added — `);
        expect(w.rows()[0]).toContain(text);
        expect(w.uploadVideo).not.toHaveBeenCalled();
      },
    );
  });

  it('a video is sent only with an address of YouTube, a refusal is told', async () => {
    const w = setup(vi.fn(), vi.fn().mockReturnValueOnce(refused('No video')));
    const box = w.el.querySelector<HTMLInputElement>('[type=url]')!;
    const button = () =>
      w.el.querySelector<HTMLButtonElement>('[type=submit]')!;
    const write = (value: string) => {
      box.value = value;
      box.dispatchEvent(new Event('input'));
      w.fixture.detectChanges();
    };
    write('https://vimeo.com/1');
    expect(button().disabled).toBe(true);
    write('https://youtu.be/dQw4w9WgXcQ');
    button().click();
    await w.settle();
    expect(w.addYoutube).toHaveBeenCalledWith({
      gameId: 'g1',
      url: 'https://youtu.be/dQw4w9WgXcQ',
    });
    expect(w.el.querySelector('[role=alert]')).not.toBeNull();
    expect(box.value).toContain('youtu.be');
  });
});
