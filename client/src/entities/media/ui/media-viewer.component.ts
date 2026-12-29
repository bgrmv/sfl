import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { DomSanitizer } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import type { MediaDTO } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import {
  isVideoFile,
  motionUrl,
  mediaBox,
  mediaSrcset,
  mediaUrl,
  videoUrl,
} from '../lib/media-url';
import { MEDIA_TEXTS } from '../i18n';
import { mediaTag } from '../lib/media-tag';
import { mediaAlt, type MediaNames, NO_NAMES } from '../lib/media-alt';

/** A shorter move of the finger is a press or a scroll, in pixels. */
const SWIPE = 48;

/**
 * One photo or video over the page (S15.9): the arrows go through the list, Esc closes, the focus
 * stays inside (a native `<dialog>`) and goes back after it. YouTube is asked for nothing until the
 * person opens the player: before that the picture is of this site (S15.6).
 */
@Component({
  selector: 'sfl-media-viewer',
  host: {
    '(keydown.arrowleft)': 'arrow($event, -1)',
    '(keydown.arrowright)': 'arrow($event, 1)',
  },
  imports: [NgTemplateOutlet, RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    dialog {
      box-sizing: border-box;
      width: min(1200px, 100%);
      max-width: 100%;
      max-height: 100dvh;
      padding: var(--sfl-pad-card);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      color: var(--sfl-text);
    }
    dialog::backdrop {
      background: rgb(0 0 0 / 80%);
    }
    .stage {
      display: flex;
      justify-content: center;
      margin: var(--sfl-gap) 0;
      background: var(--sfl-surface-2);
    }
    .stage img {
      display: block;
      width: auto;
      max-width: 100%;
      height: auto;
      max-height: 65dvh;
      object-fit: contain;
    }
    .stage video {
      display: block;
      width: 100%;
      height: auto;
      max-height: 65dvh;
      background: #000;
    }
    .stage iframe {
      width: 100%;
      aspect-ratio: 16 / 9;
      max-height: 65dvh;
      border: 0;
    }
    .cover {
      position: relative;
      padding: 0;
      border: 0;
      background: none;
      cursor: pointer;
    }
    .play {
      position: absolute;
      inset: 0;
      width: 72px;
      height: 72px;
      margin: auto;
      display: grid;
      place-items: center;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
      font-size: var(--sfl-fs-h2);
    }
    h2 {
      margin: 0;
    }
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 12px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .strip {
      display: flex;
      gap: 4px;
      overflow-x: auto;
      margin-top: var(--sfl-gap);
    }
    .strip button {
      flex: none;
      padding: 2px;
      border: 2px solid transparent;
      border-radius: var(--sfl-radius);
      background: none;
      cursor: pointer;
    }
    .strip button[aria-current='true'] {
      border-color: var(--sfl-accent);
    }
    .strip img {
      display: block;
      width: 64px;
      height: 48px;
      object-fit: cover;
    }
  `,
  template: `
    <dialog
      #dialog
      aria-labelledby="media-viewer-title"
      (close)="closed.emit()"
    >
      @if (item(); as m) {
        <div class="k-row k-between">
          <h2 id="media-viewer-title">{{ title(m) }}</h2>
          <button
            sflBtn
            variant="ghost"
            type="button"
            autofocus
            (click)="dialog.close()"
          >
            {{ t().close }}
          </button>
        </div>
        <div
          class="stage"
          (touchstart)="touch($event)"
          (touchend)="swipe($event)"
        >
          @if (isFile(m)) {
            <!-- Nothing of the video is loaded before a press: only its picture -->
            <video
              controls
              playsinline
              preload="none"
              [attr.aria-label]="alt(at())"
              [src]="videoUrl(m)"
              [poster]="url(m, 1280)"
              [width]="box(m).width"
              [height]="box(m).height"
              (error)="broken.set(true)"
            ></video>
          } @else if (m.motion && playing()) {
            <img
              [src]="motionUrl(m)"
              [style.width.px]="box(m).width"
              [width]="box(m).width"
              [height]="box(m).height"
              [alt]="alt(at())"
            />
          } @else if (m.videoId && playing()) {
            <iframe
              [src]="player()"
              [title]="alt(at())"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowfullscreen
              referrerpolicy="strict-origin-when-cross-origin"
            ></iframe>
          } @else {
            @if (m.videoId) {
              <button
                class="cover"
                type="button"
                [attr.aria-label]="t().playIt(alt(at()))"
                (click)="playing.set(true)"
              >
                <ng-container [ngTemplateOutlet]="picture" />
                <span
                  class="play"
                  aria-hidden="true"
                >
                  ▶
                </span>
              </button>
            } @else {
              <ng-container [ngTemplateOutlet]="picture" />
            }
            <ng-template #picture>
              <img
                sizes="(max-width: 1200px) 100vw, 1200px"
                [src]="url(m, 1280)"
                [srcset]="srcset(m)"
                [width]="box(m).width"
                [height]="box(m).height"
                [alt]="alt(at())"
              />
            </ng-template>
          }
        </div>
        @if (broken()) {
          <p role="alert">{{ t().cannotPlay }}</p>
        }
        <div class="k-row">
          <button
            sflBtn
            variant="ghost"
            type="button"
            [disabled]="at() === 0"
            (click)="go(-1)"
          >
            {{ t().previous }}
          </button>
          <span
            class="k-small k-muted"
            role="status"
          >
            {{ t().at(at() + 1, items().length) }}
          </span>
          <button
            sflBtn
            variant="ghost"
            type="button"
            [disabled]="at() === items().length - 1"
            (click)="go(1)"
          >
            {{ t().next }}
          </button>
          @if (m.videoId) {
            @if (!playing()) {
              <button
                sflBtn
                type="button"
                (click)="playing.set(true)"
              >
                {{ t().play }}
              </button>
            }
            <!-- When the browser does not let the player in -->
            <a
              sflBtn
              variant="ghost"
              target="_blank"
              rel="noopener"
              [href]="'https://youtu.be/' + m.videoId"
            >
              {{ t().onYouTube }}
            </a>
          } @else {
            <!-- It moves only when asked: endless motion needs a way to stop it (WCAG 2.2.2) -->
            @if (m.motion && !isFile(m)) {
              <button
                sflBtn
                type="button"
                (click)="playing.set(!playing())"
              >
                {{ playing() ? t().stop : t().play }}
              </button>
            }
            <a
              sflBtn
              variant="ghost"
              [href]="isFile(m) ? videoUrl(m) : url(m, 2560)"
              [attr.download]="isFile(m) ? '' : 'sfl-' + m.id + '.webp'"
            >
              {{ t().download }}
            </a>
          }
          <button
            sflBtn
            variant="ghost"
            type="button"
            (click)="copyLink(m)"
          >
            {{ copied() ? t().copied : t().copy }}
          </button>
        </div>
        @if (named(m.playerIds, people()); as list) {
          @if (list.length) {
            <h3 class="k-label">{{ t().people }}</h3>
            <ul data-viewer-people>
              @for (x of list; track x.label) {
                <li>
                  <a
                    [routerLink]="x.link | sflPage"
                    (click)="dialog.close()"
                  >
                    <sfl-person-name
                      [of]="x.id"
                      [text]="x.label"
                    />
                  </a>
                </li>
              }
            </ul>
          }
        }
        @if (named(m.tagIds, tags()); as list) {
          @if (list.length || tag(m)) {
            <h3 class="k-label">{{ t().tags }}</h3>
            <ul data-viewer-tags>
              @if (tag(m); as own) {
                <li>
                  <a
                    [routerLink]="['/media'] | sflPage"
                    [queryParams]="{ season: m.season, game: m.gameId }"
                    (click)="dialog.close()"
                  >
                    #{{ own }}
                  </a>
                </li>
              }
              @for (x of list; track x.label) {
                <li>
                  <a
                    [routerLink]="x.link | sflPage"
                    (click)="dialog.close()"
                  >
                    #{{ x.label }}
                  </a>
                </li>
              }
            </ul>
          }
        }
        @if (items().length > 1) {
          <div
            class="strip"
            role="group"
            [attr.aria-label]="t().all"
          >
            @for (x of items(); track x.id; let i = $index) {
              <button
                type="button"
                [attr.aria-label]="alt(i)"
                [attr.aria-current]="i === at()"
                (click)="at.set(i)"
              >
                <img
                  loading="lazy"
                  alt=""
                  [src]="url(x, 320)"
                />
              </button>
            }
          </div>
        }
      }
    </dialog>
  `,
})
export class MediaViewerComponent {
  readonly items = input.required<readonly MediaDTO[]>();
  /** The place in the list to open with. */
  readonly start = input(0);
  readonly people = input<MediaNames>(NO_NAMES);
  readonly tags = input<MediaNames>(NO_NAMES);
  readonly closed = output();

  private readonly sanitizer = inject(DomSanitizer);
  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly at = linkedSignal(() => this.start());
  protected readonly item = computed(() => this.items()[this.at()] ?? null);
  /** The next video starts closed again. */
  protected readonly playing = linkedSignal({
    source: this.item,
    computation: () => false,
  });
  protected readonly broken = linkedSignal({
    source: this.item,
    computation: () => false,
  });
  protected readonly copied = linkedSignal({
    source: this.item,
    computation: () => false,
  });
  /** The id is of 11 safe characters: the server checked it when the video was added. */
  protected readonly player = computed(() => {
    const id = this.item()?.videoId ?? '';
    // eslint-disable-next-line no-restricted-syntax -- the id is checked below, the site is ours to choose
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      /^[\w-]{11}$/.test(id)
        ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`
        : 'about:blank',
    );
  });

  protected readonly t = MEDIA_TEXTS;
  protected readonly tag = mediaTag;
  protected readonly url = mediaUrl;
  protected readonly videoUrl = videoUrl;
  protected readonly motionUrl = motionUrl;
  protected readonly isFile = isVideoFile;
  protected readonly srcset = mediaSrcset;
  protected readonly box = mediaBox;

  constructor() {
    effect(() => {
      const { nativeElement } = this.dialog();
      if (!nativeElement.open) nativeElement.showModal?.();
    });
  }

  protected alt(i: number) {
    return mediaAlt(this.t(), this.items(), i, {
      people: this.people(),
      tags: this.tags(),
    });
  }

  protected title(m: MediaDTO) {
    return m.caption || (m.kind === 'video' ? this.t().video : this.t().photo);
  }

  protected go(step: number) {
    this.at.update(i =>
      Math.min(Math.max(i + step, 0), this.items().length - 1),
    );
  }

  /** In a video the arrows rewind it. */
  protected arrow({ target }: Event, step: number) {
    if (!(target instanceof HTMLVideoElement)) this.go(step);
  }

  private from: { x: number; y: number } | null = null;
  /** One finger only: two are zooming the photo. On a video the finger moves its slider. */
  protected touch({ touches, target }: TouchEvent) {
    if (target instanceof HTMLVideoElement) return;
    const { clientX: x, clientY: y } = touches[0];
    this.from = touches.length === 1 ? { x, y } : null;
  }
  protected swipe({ changedTouches }: TouchEvent) {
    const from = this.from;
    this.from = null;
    // A zoomed page is moved by the finger, not turned
    if (!from || (globalThis.visualViewport?.scale ?? 1) > 1.05) return;
    const x = changedTouches[0].clientX - from.x;
    const y = changedTouches[0].clientY - from.y;
    if (Math.abs(x) >= SWIPE && Math.abs(x) > 2 * Math.abs(y)) {
      this.go(x < 0 ? 1 : -1);
    }
  }

  protected named(ids: readonly string[], names: MediaNames) {
    return ids.flatMap(id => {
      const named = names.get(id);
      return named ? [{ id, ...named }] : [];
    });
  }

  /** The album opened on this photo. */
  protected async copyLink(m: MediaDTO) {
    const link = new URL('/media', location.origin);
    link.searchParams.set('open', m.id);
    if (m.season) link.searchParams.set('season', String(m.season));
    try {
      await navigator.clipboard.writeText(link.href);
      this.copied.set(true);
    } catch {
      this.copied.set(false);
    }
  }
}
