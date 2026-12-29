import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MediaService } from '@entities/media';
import { youtubeId } from '@sfl/domain';
import {
  GIF_MAX_BYTES,
  MEDIA_MAX_BYTES,
  MEDIA_MIME_TYPES,
  type MediaDTO,
  type MediaInput,
  MOTION_MAX_BYTES,
  VIDEO_MAX_BYTES,
} from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { FeatureService, KIT } from '@shared/ui/kit';
import {
  filter,
  lastValueFrom,
  type Observable,
  Subject,
  takeUntil,
  tap,
} from 'rxjs';
import type {
  Compressed,
  CompressProblem,
  FromWorker,
} from '../lib/video-compress/messages';
import { VideoCompressor } from '../lib/video-compress/video-compressor';

type State =
  | 'waiting'
  | 'compressing'
  | 'sending'
  | 'added'
  | 'known'
  | 'cancelled'
  | 'failed';
/** Not over yet: can be cancelled. */
const OPEN: readonly State[] = ['waiting', 'compressing', 'sending'];
interface Files {
  file: File;
  /** The picture of a video and its moving preview: files of the same name (S15.20, S15.22). */
  cover: File | null;
  motion: File | null;
}
interface Sent extends Files {
  /** The compressed, then the sent part of a video, in percent. */
  percent: number;
  state: State;
  reason: string;
}

const WORDS: Record<State, string> = {
  waiting: 'waits',
  compressing: 'compressing…',
  sending: 'uploading…',
  added: 'added',
  known: 'already in the album',
  cancelled: 'cancelled',
  failed: 'not added',
};
const PROBLEMS: Record<CompressProblem, string> = {
  unreadable: 'it is damaged or not a video',
  codec:
    'this browser cannot read it: try another browser, or compress it with the script',
  encoder: 'this browser cannot compress it: try Chrome or Edge',
  absent: 'this browser cannot compress videos: try Chrome or Edge',
  broken: 'compressing broke off: try again, or compress it with the script',
};
const MB = 1024 * 1024;

/** Plain words on how to compress a video, in the repository of the site. */
const HELP = 'https://github.com/bgrmv/sfl/blob/main/docs/runbooks/video.md';

let uploads = 0;

/**
 * Photos and videos from this computer and a video of YouTube (S15.8, S15.10, S15.20). The files go one by one: the
 * server reads one at a time, and one bad file does not stop the others.
 */
@Component({
  selector: 'sfl-media-upload',
  imports: [...KIT],
  providers: [MediaService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'busy() && $event.preventDefault()' },
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    .drop {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: var(--sfl-pad-card);
      border: 2px dashed var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .drop.over {
      border-color: var(--sfl-accent);
    }
    ul {
      max-height: 240px;
      margin: 0;
      padding: 0;
      overflow-y: auto;
      list-style: none;
    }
    li {
      overflow-wrap: anywhere;
    }
    .failed {
      color: var(--sfl-neg);
    }
    form {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: 8px 12px;
    }
    form .k-field {
      flex: 1 1 240px;
    }
    p {
      margin: 0;
    }
  `,
  template: `
    <div
      class="drop"
      [class.over]="over()"
      (dragover)="$event.preventDefault(); over.set(!disabled())"
      (dragleave)="over.set(false)"
      (drop)="drop($event)"
    >
      <label [for]="id">
        {{ withVideo() ? 'Photos and videos' : 'Photos' }} from this computer,
        or drop them here
      </label>
      <input
        class="k-input"
        type="file"
        multiple
        [id]="id"
        [accept]="accept()"
        [disabled]="disabled() || busy()"
        (change)="pick($any($event.target))"
      />
      @if (tag()) {
        <span class="k-hint">
          Every file gets the tag #{{ tag() }} by itself.
        </span>
      }
      <span class="k-hint">
        JPG, PNG or WebP, up to {{ maxMb }} MB each, or a GIF, up to
        {{ maxGif }} MB. The place where a photo was taken is removed. Photos
        can show people: publish only what the league agreed to.
      </span>
      @if (withVideo()) {
        <span class="k-hint">
          @if (compresses()) {
            A video straight from a phone is compressed here, in this browser:
            keep the page open. Files the script made go as they are, the video
            and its pictures at once.
          } @else {
            A video must be compressed first, to WebM or MP4: add all the files
            the script made at once, the video and its pictures.
          }
          <a
            target="_blank"
            rel="noopener"
            [href]="help"
          >
            How to do it
          </a>
        </span>
      }
    </div>
    @if (sent().length) {
      <p
        role="status"
        class="k-small"
      >
        {{ finished() }} of {{ sent().length }} done
      </p>
      <ul class="k-small">
        @for (s of sent(); track $index) {
          <li [class.failed]="s.state === 'failed'">
            {{ s.file.name }}: {{ words[s.state] }}
            @if (isOpen(s) && s.percent) {
              {{ s.percent }}%
            }
            @if (s.reason) {
              — {{ s.reason }}
            }
            @if (isOpen(s)) {
              <button
                sflBtn
                variant="ghost"
                type="button"
                [attr.aria-label]="'Cancel ' + s.file.name"
                (click)="cancel($index)"
              >
                Cancel
              </button>
            }
          </li>
        }
      </ul>
      @if (failed().length && !busy()) {
        <div class="k-row">
          <button
            sflBtn
            variant="ghost"
            type="button"
            [disabled]="disabled()"
            (click)="retry()"
          >
            Try the failed ones again
          </button>
        </div>
      }
    }
    <form (submit)="$event.preventDefault(); addVideo()">
      <div class="k-field">
        <label [for]="id + '-video'">Video: a link of YouTube</label>
        <input
          class="k-input"
          type="url"
          autocomplete="off"
          placeholder="https://youtu.be/…"
          [id]="id + '-video'"
          [disabled]="disabled()"
          [value]="link()"
          (input)="link.set($any($event.target).value); videoError.set('')"
        />
      </div>
      <button
        sflBtn
        type="submit"
        [disabled]="disabled() || adding() || !videoReady()"
      >
        {{ adding() ? 'Adding…' : 'Add the video' }}
      </button>
    </form>
    @if (videoError()) {
      <p
        class="k-small failed"
        role="alert"
      >
        {{ videoError() }}
      </p>
    }
  `,
})
export class MediaUploadComponent {
  private readonly media = inject(MediaService);
  /** What every file gets: the game, the season, the players, hidden or not. */
  readonly fields = input<MediaInput>({});
  /** The tag of the season and the game the files will have (S15.26), without the `#`. */
  readonly tag = input('');
  readonly disabled = input(false);
  /** A photo or a video is in the album; one that was there already comes with `duplicate`. */
  readonly added = output<MediaDTO>();

  protected readonly id = `media-upload-${++uploads}`;
  private readonly features = inject(FeatureService);
  private readonly compressor = inject(VideoCompressor);
  /** The number of a cancelled file in the list. */
  private readonly cancelled = new Subject<number>();
  protected readonly withVideo = computed(() =>
    this.features.isOn('FF_ADMIN_MEDIA_VIDEO'),
  );
  protected readonly compresses = computed(
    () => this.withVideo() && this.features.isOn('FF_ADMIN_MEDIA_COMPRESS'),
  );
  protected readonly accept = computed(() =>
    [
      ...MEDIA_MIME_TYPES,
      ...(this.withVideo() ? ['video/mp4', 'video/webm'] : []),
      // The type of an MOV is not known to every system
      ...(this.compresses() ? ['video/*', '.mov'] : []),
    ].join(','),
  );
  protected readonly help = HELP;
  protected readonly maxMb = MEDIA_MAX_BYTES / MB;
  protected readonly maxGif = GIF_MAX_BYTES / MB;
  protected readonly words = WORDS;
  protected readonly over = signal(false);
  protected readonly busy = signal(false);
  protected readonly sent = signal<readonly Sent[]>([]);
  protected readonly failed = computed(() =>
    this.sent().filter(s => s.state === 'failed'),
  );
  protected readonly finished = computed(
    () => this.sent().filter(s => !this.isOpen(s)).length,
  );

  protected readonly link = signal('');
  protected readonly adding = signal(false);
  protected readonly videoError = signal('');
  protected readonly videoReady = computed(() => !!youtubeId(this.link()));

  constructor() {
    // Without the page nobody waits for a video: the computer is not kept busy
    inject(DestroyRef).onDestroy(() =>
      this.sent().forEach((s, i) => this.isOpen(s) && this.cancel(i)),
    );
  }

  protected isOpen(sent: Sent): boolean {
    return OPEN.includes(sent.state);
  }

  protected cancel(at: number) {
    this.mark(at, 'cancelled');
    this.cancelled.next(at);
  }

  protected pick(box: HTMLInputElement) {
    const files = [...(box.files ?? [])];
    // The same file can be chosen again after a failure
    box.value = '';
    void this.send(files);
  }

  protected drop(event: DragEvent) {
    event.preventDefault();
    this.over.set(false);
    if (this.disabled() || this.busy()) return;
    void this.send([...(event.dataTransfer?.files ?? [])]);
  }

  protected retry() {
    void this.send(
      this.failed().flatMap(s =>
        [s.file, s.cover, s.motion].filter(f => f !== null),
      ),
    );
  }

  private async send(files: File[]) {
    if (!files.length || this.busy()) return;
    this.busy.set(true);
    const list = this.withVideo()
      ? pairs(files)
      : files.map(file => ({ file, cover: null, motion: null }));
    this.sent.set(
      list.map(one => ({
        ...one,
        percent: 0,
        state: 'waiting' as const,
        reason: '',
      })),
    );
    // The choice of the moment they were sent: a change meanwhile is for the next ones
    const fields = this.fields();
    for (const [i, one] of list.entries()) {
      if (this.stopped(i)) continue;
      const reason = refusal(one, this.withVideo(), this.compresses());
      if (reason) {
        this.mark(i, 'failed', reason);
        continue;
      }
      if (!isVideo(one.file)) {
        await this.upload(i, this.media.upload(one.file, fields));
        continue;
      }
      // Its pictures beside it: the script has made it ready
      if (!this.compresses() || one.cover || one.motion) {
        await this.uploadVideo(i, one, fields);
        continue;
      }
      const ready = await this.compress(i, one.file);
      if (!ready) continue;
      const refused = await this.uploadVideo(i, ready.files, fields);
      // A light file went as it was and the site wants another: compress it after all
      if (refused === 400 && !ready.compressed) {
        const again = await this.compress(i, one.file, true);
        if (again) await this.uploadVideo(i, again.files, fields);
      }
    }
    this.busy.set(false);
  }

  /** `null`: it did not work out or was cancelled, and the list says so. */
  private async compress(at: number, file: File, force = false) {
    this.start(at, 'compressing');
    const last = await lastValueFrom(
      this.compressor.run(file, force).pipe(
        tap(message => {
          if ('share' in message) this.progress(at, message.share);
        }),
        filter(
          (m): m is Exclude<FromWorker, { share: number }> => !('share' in m),
        ),
        takeUntil(this.cancelled.pipe(filter(i => i === at))),
      ),
      { defaultValue: null },
    );
    if (!last || this.stopped(at)) return null;
    if ('problem' in last) {
      this.mark(at, 'failed', PROBLEMS[last.problem]);
      return null;
    }
    if (last.done.about.sound === 'lost') {
      this.mark(
        at,
        'failed',
        'this browser cannot read its sound: try another browser, or compress it with the script',
      );
      return null;
    }
    const files = filesOf(file, last.done);
    if (files.file.size > VIDEO_MAX_BYTES) {
      this.mark(at, 'failed', `over ${VIDEO_MAX_BYTES / MB} MB: cut it first`);
      return null;
    }
    return { files, compressed: !!last.done.video };
  }

  private uploadVideo(
    at: number,
    { file, cover, motion }: Files,
    fields: MediaInput,
  ) {
    return this.upload(
      at,
      this.media.uploadVideo(file, { cover, motion }, fields, share =>
        this.progress(at, share),
      ),
    );
  }

  /** Gives the status of a refusal. */
  private async upload(at: number, request: Observable<MediaDTO>) {
    this.start(at, 'sending');
    const result = await lastValueFrom(
      request.pipe(
        toResult(),
        takeUntil(this.cancelled.pipe(filter(i => i === at))),
      ),
      { defaultValue: null },
    );
    if (!result || this.stopped(at)) return null;
    if (!result.ok) {
      this.mark(at, 'failed', apiErrorMessage(result.error));
      return result.error.status;
    }
    this.mark(at, result.value.duplicate ? 'known' : 'added');
    this.added.emit(result.value);
    return null;
  }

  private stopped(at: number): boolean {
    return this.sent()[at]?.state === 'cancelled';
  }

  private start(at: number, state: State) {
    this.mark(at, state);
    this.progress(at, 0);
  }

  private mark(at: number, state: State, reason = '') {
    this.sent.update(list =>
      list.map((s, i) => (i === at ? { ...s, state, reason } : s)),
    );
  }

  private progress(at: number, share: number) {
    const percent = Math.floor(share * 100);
    if (this.sent()[at]?.percent === percent) return;
    this.sent.update(list =>
      list.map((s, i) => (i === at ? { ...s, percent } : s)),
    );
  }

  protected addVideo() {
    if (!this.videoReady() || this.adding()) return;
    this.adding.set(true);
    this.videoError.set('');
    this.media
      .addYoutube({ ...this.fields(), url: this.link().trim() })
      .pipe(toResult())
      .subscribe(result => {
        this.adding.set(false);
        if (!result.ok) {
          return this.videoError.set(apiErrorMessage(result.error));
        }
        this.link.set('');
        this.added.emit(result.value);
      });
  }
}

const isReady = (file: File) => /\.(mp4|webm)$/i.test(file.name);
const isVideo = (file: File) =>
  isReady(file) ||
  /^video\//.test(file.type) ||
  /\.(mov|m4v|avi|mkv|3gp)$/i.test(file.name);

/** The name stays: the site reads the date from it when the video has none. */
function filesOf(file: File, { video, cover, motion }: Compressed): Files {
  const base = file.name.replace(/\.[^.]*$/, '');
  const named = (blob: Blob, kind: string) =>
    new File([blob], `${base}.${kind}`, { type: blob.type });
  return {
    file: video ? named(video, 'webm') : file,
    cover: named(cover, 'jpg'),
    motion:
      motion && motion.size <= MOTION_MAX_BYTES ? named(motion, 'webp') : null,
  };
}

/** `video-<date>.webm` and `preview-<date>.webp` are one: so the script of the league calls them. */
const nameOf = (file: File) =>
  file.name
    .toLowerCase()
    .replace(/\.[^.]*$/, '')
    .replace(/^(video|preview)-/, '');

/** Pictures of the same name as a video are of that video, not photos of the album. */
function pairs(files: readonly File[]) {
  const videos = new Set(files.filter(isVideo).map(nameOf));
  const of = (kind: RegExp) =>
    new Map(
      files
        .filter(f => kind.test(f.name) && videos.has(nameOf(f)))
        .map(f => [nameOf(f), f]),
    );
  const covers = of(/\.jpe?g$/i);
  const motions = of(/\.webp$/i);
  return files
    .filter(f => covers.get(nameOf(f)) !== f && motions.get(nameOf(f)) !== f)
    .map(file => ({
      file,
      cover: (isVideo(file) && covers.get(nameOf(file))) || null,
      motion: (isVideo(file) && motions.get(nameOf(file))) || null,
    }));
}

/** What is known without the server. */
function refusal(
  { file, motion }: Files,
  withVideo: boolean,
  compresses: boolean,
): string {
  if (motion && motion.size > MOTION_MAX_BYTES) {
    return `${motion.name} is over ${MOTION_MAX_BYTES / MB} MB: add the video without it`;
  }
  if (isVideo(file)) {
    if (!withVideo) return 'videos as files are switched off';
    if (compresses) return '';
    if (!isReady(file)) return 'compress it to WebM or MP4 first';
    return file.size > VIDEO_MAX_BYTES ? `over ${VIDEO_MAX_BYTES / MB} MB` : '';
  }
  if (/\.hei[cf]$/i.test(file.name) || /hei[cf]/.test(file.type)) {
    return 'HEIC of an iPhone cannot be read: save it as JPEG';
  }
  if (/\.gif$/i.test(file.name) && file.size > GIF_MAX_BYTES) {
    return `over ${GIF_MAX_BYTES / MB} MB`;
  }
  if (file.size > MEDIA_MAX_BYTES) return `over ${MEDIA_MAX_BYTES / MB} MB`;
  return '';
}
