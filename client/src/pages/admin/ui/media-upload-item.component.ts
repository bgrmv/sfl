import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { durationText, mediaUrl } from '@entities/media';
import type { MediaDTO } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import type { Compressed } from '../lib/video-compress/messages';

export type State =
  | 'waiting'
  | 'compressing'
  | 'sending'
  | 'added'
  | 'known'
  | 'cancelled'
  | 'failed';
/** Not over yet: can be cancelled. */
export const isOpen = (state: State) =>
  state === 'waiting' || state === 'compressing' || state === 'sending';

export interface Files {
  file: File;
  /** The picture of a video and its moving preview: files of the same name (S15.20, S15.22). */
  cover: File | null;
  motion: File | null;
}
export interface Sent extends Files {
  /** The compressed, then the sent part of a video, in percent. */
  percent: number;
  state: State;
  reason: string;
  /** What this browser made of a video (S15.25). */
  ready: { files: Files; about: Compressed['about'] } | null;
  /** What the site answered. */
  media: MediaDTO | null;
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
const SOUND = { kept: 'with sound', none: 'no sound', lost: '' };

const mb = (file: Blob) => `${(file.size / 1024 / 1024).toFixed(1)} MB`;

/** One file on its way to the album: its picture, how far it is, and a video before and after. */
@Component({
  selector: 'sfl-media-upload-item',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      grid-template-columns: 96px minmax(0, 1fr);
      gap: 4px 12px;
      align-items: center;
      padding: 8px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .picture {
      display: grid;
      place-items: center;
      width: 96px;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-muted);
    }
    .picture img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .text {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .failed {
      color: var(--sfl-neg);
    }
    progress {
      width: 100%;
      height: 6px;
      border: 0;
      border-radius: 3px;
      overflow: hidden;
      appearance: none;
      background: var(--sfl-surface-2);
    }
    progress::-webkit-progress-bar {
      background: var(--sfl-surface-2);
    }
    progress::-webkit-progress-value {
      background: var(--sfl-accent);
    }
    progress::-moz-progress-bar {
      background: var(--sfl-accent);
    }
    .compare {
      display: grid;
      grid-column: 1 / -1;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 12px;
      margin-top: 4px;
    }
    figure {
      margin: 0;
    }
    figure video,
    figure img {
      display: block;
      width: 100%;
      max-height: 320px;
      border-radius: var(--sfl-radius);
      background: #000;
      object-fit: contain;
    }
    figcaption {
      margin-top: 4px;
    }
  `,
  template: `
    <div class="picture">
      @if (picture(); as src) {
        <img
          alt=""
          [src]="src"
        />
      } @else {
        <sfl-icon name="camera" />
      }
    </div>
    <div class="text">
      <div
        class="line"
        [class.failed]="item().state === 'failed'"
      >
        <b>{{ item().file.name }}:</b>
        {{ words[item().state] }}
        @if (open() && item().percent) {
          {{ item().percent }}%
        }
        @if (item().reason) {
          — {{ item().reason }}
        }
      </div>
      @if (open() && item().state !== 'waiting') {
        <progress
          max="100"
          [attr.aria-label]="item().file.name"
          [value]="item().percent"
        ></progress>
      }
      @if (facts()) {
        <div class="facts k-hint">{{ facts() }}</div>
      }
      @if (open() || item().ready) {
        <div class="k-row">
          @if (open()) {
            <button
              sflBtn
              variant="ghost"
              size="sm"
              type="button"
              [attr.aria-label]="'Cancel ' + item().file.name"
              (click)="cancelled.emit()"
            >
              Cancel
            </button>
          }
          @if (item().ready) {
            <button
              sflBtn
              variant="ghost"
              size="sm"
              type="button"
              [attr.aria-expanded]="comparing()"
              [attr.aria-label]="'Before and after: ' + item().file.name"
              (click)="comparing.set(!comparing())"
            >
              {{ comparing() ? 'Hide the videos' : 'Before and after' }}
            </button>
          }
        </div>
      }
    </div>
    @if (compared(); as c) {
      <div class="compare">
        @for (v of c.videos; track v.name) {
          <figure>
            <video
              controls
              playsinline
              preload="metadata"
              [src]="v.src"
              [attr.aria-label]="v.name"
            ></video>
            <figcaption class="k-hint">{{ v.name }}</figcaption>
          </figure>
        }
        @if (c.motion) {
          <figure>
            <img
              alt="Moving preview"
              [src]="c.motion"
            />
            <figcaption class="k-hint">Moving preview</figcaption>
          </figure>
        }
      </div>
    }
  `,
})
export class MediaUploadItemComponent {
  readonly item = input.required<Sent>();
  readonly cancelled = output<void>();

  protected readonly words = WORDS;
  protected readonly open = computed(() => isOpen(this.item().state));
  protected readonly comparing = signal(false);

  // Not the whole item: every percent makes a new one, the files stay the same
  private readonly ready = computed(() => this.item().ready);
  private readonly file = computed(() => this.item().file);
  private readonly cover = computed(
    () => this.ready()?.files.cover ?? this.item().cover,
  );
  private readonly coverUrl = signal('');
  protected readonly compared = signal<{
    videos: { name: string; src: string }[];
    motion: string;
  } | null>(null);

  /** A photo of 20 MB is not drawn here: its small copy comes from the site. */
  protected readonly picture = computed(() => {
    const media = this.item().media;
    return this.coverUrl() || (media ? mediaUrl(media, 320) : '');
  });

  protected readonly facts = computed(() => {
    const ready = this.ready();
    if (!ready) return '';
    const { files, about } = ready;
    const same = files.file === this.file();
    return [
      same
        ? `${mb(files.file)}, light already: goes as it is`
        : `${mb(this.file())} → ${mb(files.file)}`,
      durationText({ duration: Math.round(about.seconds) }),
      same ? '' : about.to.replace('x', '×'),
      SOUND[about.sound],
      about.hdr && !same ? 'HDR made ordinary: check the colours' : '',
    ]
      .filter(Boolean)
      .join(' · ');
  });

  constructor() {
    effect(done => {
      const cover = this.cover();
      const url = cover ? URL.createObjectURL(cover) : '';
      this.coverUrl.set(url);
      done(() => url && URL.revokeObjectURL(url));
    });
    effect(done => {
      const files = this.comparing() ? this.ready()?.files : undefined;
      if (!files) return this.compared.set(null);
      const urls: string[] = [];
      const address = (blob: Blob) => {
        urls.push(URL.createObjectURL(blob));
        return urls.at(-1)!;
      };
      const before = this.file();
      this.compared.set({
        videos: [
          { name: 'Before', src: address(before) },
          ...(files.file === before
            ? []
            : [{ name: 'After', src: address(files.file) }]),
        ],
        motion: files.motion ? address(files.motion) : '',
      });
      done(() => urls.forEach(url => URL.revokeObjectURL(url)));
    });
  }
}
