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
  viewChildren,
} from '@angular/core';
import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { DomSanitizer } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import type { MediaDTO } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { MEDIA_IMAGES, mediaSrc, mediaWidths } from '../lib/media-image';
import { isVideoFile, motionUrl, mediaUrl, videoUrl } from '../lib/media-url';
import { MEDIA_TEXTS } from '../i18n';
import { mediaTag, mediaTagLink } from '../lib/media-tag';
import { mediaAlt, type MediaNames, named, NO_NAMES } from '../lib/media-alt';

/** A shorter move of the finger is a press or a scroll, in pixels. */
const SWIPE = 48;

/**
 * One photo or video over the page (S15.9): the arrows go through the list, Esc closes, the focus
 * stays inside (a native `<dialog>`) and goes back after it. The window is of one size whatever the
 * photo is, and nothing in it moves from one to the next (S15.29). YouTube is asked for nothing until the
 * person opens the player: before that the picture is of this site (S15.6).
 */
@Component({
  selector: 'sfl-media-viewer',
  host: {
    '(keydown.arrowleft)': 'arrow($event, -1)',
    '(keydown.arrowright)': 'arrow($event, 1)',
    '(click)': 'outside($event)',
  },
  imports: [NgOptimizedImage, NgTemplateOutlet, RouterLink, ...KIT],
  providers: [MEDIA_IMAGES],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    dialog {
      box-sizing: border-box;
      width: min(1280px, 100vw - 32px);
      max-width: none;
      height: min(900px, 100dvh - 32px);
      max-height: none;
      padding: 0;
      border: 1px solid var(--sfl-border);
      border-top: 3px solid var(--sfl-fill);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      color: var(--sfl-text);
      overflow: hidden;
    }
    dialog[open] {
      display: grid;
      grid-template:
        'stage side' minmax(0, 1fr)
        'strip side' auto
        'bar bar' auto / minmax(0, 1fr) 300px;
    }
    dialog::backdrop {
      background: rgb(0 0 0 / 80%);
    }
    /* The photo is on black in both themes, with its own colours around it */
    .stage {
      grid-area: stage;
      position: relative;
      overflow: hidden;
      background: #000;
      color: #fff;
    }
    .glow {
      object-fit: cover;
      filter: blur(28px);
      opacity: 0.45;
      transform: scale(1.15);
    }
    .shown {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
      object-fit: contain;
    }
    .cover {
      padding: 0;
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
    [role='alert'] {
      position: absolute;
      inset: auto 16px 16px;
      margin: 0;
      padding: 12px 16px;
      border-radius: var(--sfl-radius);
      background: rgb(0 0 0 / 85%);
    }
    .side {
      grid-area: side;
      padding: 20px;
      display: flex;
      flex-direction: column;
      border-left: 1px solid var(--sfl-border);
      overflow-y: auto;
    }
    h3 {
      margin: 0 0 12px;
      font: 600 18px / 1.3 var(--sfl-font-head);
    }
    h3 b {
      color: var(--sfl-accent);
    }
    ul {
      margin: 0 0 28px;
      padding: 0;
      list-style: none;
    }
    /* However many people there are, the tags under them stay in sight */
    .people {
      display: grid;
      flex: 0 1 auto;
      align-content: start;
      gap: 4px;
      min-height: 150px;
      overflow-y: auto;
    }
    .people a {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 44px;
      color: var(--sfl-text);
      text-decoration: none;
    }
    .people a[href]:hover {
      color: var(--sfl-accent);
    }
    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
    }
    .tags a {
      display: inline-flex;
      align-items: center;
      min-height: 36px;
      padding: 0 12px;
      border: 1px solid color-mix(in srgb, var(--sfl-muted) 65%, var(--sfl-bg));
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-text);
      font: 600 var(--sfl-fs-sm) / 1.3 var(--sfl-font-head);
      text-decoration: none;
      overflow-wrap: anywhere;
    }
    .tags a[href] {
      color: var(--sfl-accent);
    }
    .tags a[href]:hover {
      border-color: var(--sfl-accent);
    }
    a:focus-visible,
    .strip button:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .strip {
      grid-area: strip;
      display: flex;
      gap: 8px;
      padding: 12px 16px;
      overflow-x: auto;
    }
    .strip button {
      position: relative;
      flex: none;
      width: 80px;
      height: 60px;
      padding: 0;
      border: 0;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      overflow: hidden;
      cursor: pointer;
      opacity: 0.7;
    }
    .strip button:hover {
      opacity: 1;
    }
    .strip button[aria-current='true'] {
      opacity: 1;
      box-shadow: 0 0 0 3px var(--sfl-accent);
    }
    .strip img {
      object-fit: cover;
    }
    .kind {
      position: absolute;
      right: 4px;
      bottom: 4px;
      display: grid;
      padding: 3px;
      border-radius: var(--sfl-radius);
      background: rgb(0 0 0 / 72%);
      color: #fff;
    }
    .bar {
      grid-area: bar;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      border-top: 1px solid var(--sfl-border);
    }
    .at {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-width: 84px;
      justify-content: center;
      font: 600 16px / 1.3 var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
    }
    .at sfl-icon {
      color: var(--sfl-accent);
    }
    .grow {
      flex: 1;
    }
    .bar sfl-icon {
      flex: none;
    }
    @media (max-width: 860px) {
      dialog {
        width: 100vw;
        height: 100dvh;
        border-width: 3px 0 0;
        border-radius: 0;
      }
      dialog[open] {
        grid-template:
          'stage' minmax(0, 1fr)
          'strip' auto
          'side' 30dvh
          'bar' auto / minmax(0, 1fr);
      }
      .side {
        display: block;
        padding: 12px 16px;
        border-top: 1px solid var(--sfl-border);
        border-left: 0;
      }
      .people {
        grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
        gap: 0 12px;
        min-height: 0;
        overflow: visible;
      }
      ul {
        margin-bottom: 16px;
      }
      .bar {
        padding: 8px 12px;
      }
      .at {
        min-width: 64px;
      }
    }
    /* The words stay for a screen reader: with them the row does not fit */
    @media (max-width: 620px) {
      .bar {
        gap: 6px;
        flex-wrap: nowrap;
      }
      .at {
        gap: 4px;
        white-space: nowrap;
      }
      .bar :is(a, button):has(.word) {
        padding: 0 12px;
      }
      .word {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    }
  `,
  template: `
    <dialog
      #dialog
      [attr.aria-label]="alt(at())"
      (close)="closed.emit()"
    >
      <!-- Another photo is another <img>: the old one is not on the screen under the new words -->
      @for (m of shown(); track m.id) {
        <div
          class="stage"
          (touchstart)="touch($event)"
          (touchend)="swipe($event)"
        >
          <img
            class="glow"
            fill
            alt=""
            sizes="80px"
            [ngSrc]="src(m)"
            [ngSrcset]="widths(m)"
            priority
          />
          @if (isFile(m)) {
            <!-- Nothing of the video is loaded before a press: only its picture -->
            <video
              class="shown"
              controls
              playsinline
              preload="none"
              [attr.aria-label]="alt(at())"
              [src]="videoUrl(m)"
              [poster]="url(m, 1280)"
              (error)="broken.set(true)"
            ></video>
          } @else if (m.videoId && playing()) {
            <iframe
              class="shown"
              [src]="player()"
              [title]="alt(at())"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowfullscreen
              referrerpolicy="strict-origin-when-cross-origin"
            ></iframe>
          } @else {
            @if (m.videoId || m.motion) {
              <button
                class="shown cover"
                type="button"
                [attr.aria-label]="playing() ? t().stop : t().playIt(alt(at()))"
                (click)="playing.set(!playing())"
              >
                @if (playing()) {
                  <!-- It moves only when asked: endless motion needs a way to stop it (WCAG 2.2.2) -->
                  <img
                    class="shown"
                    alt=""
                    [src]="motionUrl(m)"
                  />
                } @else {
                  <ng-container [ngTemplateOutlet]="picture" />
                  <span
                    class="play"
                    aria-hidden="true"
                  >
                    ▶
                  </span>
                }
              </button>
            } @else {
              <ng-container [ngTemplateOutlet]="picture" />
            }
            <ng-template #picture>
              <img
                class="shown"
                fill
                priority
                sizes="(max-width: 860px) 100vw, 980px"
                [ngSrc]="src(m)"
                [ngSrcset]="widths(m)"
                [alt]="alt(at())"
              />
            </ng-template>
          }
          @if (broken()) {
            <p role="alert">{{ t().cannotPlay }}</p>
          }
        </div>
        <div class="side">
          @let who = named(m.playerIds, people());
          <h3>
            {{ m.kind === 'video' ? t().peopleOfVideo : t().people }}
            @if (who.length) {
              <b>{{ who.length }}</b>
            }
          </h3>
          <ul
            class="people"
            data-viewer-people
          >
            @for (x of who; track x.id) {
              <li>
                <a
                  [routerLink]="x.link | sflPage"
                  (click)="dialog.close()"
                >
                  <sfl-avatar
                    [text]="x.letters ?? ''"
                    [src]="x.avatar ?? null"
                    [deceased]="!!x.deceased"
                    [size]="36"
                  />
                  <sfl-person-name
                    [of]="x.id"
                    [text]="x.label"
                  />
                </a>
              </li>
            } @empty {
              <li class="k-muted">{{ t().nobody }}</li>
            }
          </ul>
          @let marks = named(m.tagIds, tags());
          @if (marks.length || tag(m)) {
            <h3>{{ t().tags }}</h3>
            <ul
              class="tags"
              data-viewer-tags
            >
              @if (tag(m); as own) {
                <li>
                  <a
                    [routerLink]="tagLink(m) | sflPage"
                    (click)="dialog.close()"
                  >
                    #{{ own }}
                  </a>
                </li>
              }
              @for (x of marks; track x.id) {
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
        </div>
      }
      @if (items().length > 1) {
        <div
          class="strip"
          role="group"
          [attr.aria-label]="t().all"
        >
          @for (x of items(); track x.id; let i = $index) {
            <button
              #thumb
              type="button"
              [attr.aria-label]="alt(i)"
              [attr.aria-current]="i === at()"
              (click)="at.set(i)"
            >
              <img
                fill
                alt=""
                sizes="80px"
                [ngSrc]="src(x)"
                [ngSrcset]="widths(x)"
              />
              <span class="kind">
                <sfl-icon
                  aria-hidden="true"
                  [name]="x.kind === 'video' ? 'video' : 'camera'"
                  [size]="14"
                />
              </span>
            </button>
          }
        </div>
      }
      <!-- Outside of the loop: a button keeps the focus while the photos change -->
      @if (item(); as m) {
        <div class="bar">
          @if (items().length > 1) {
            <button
              sflBtn
              variant="ghost"
              type="button"
              [disabled]="at() === 0"
              (click)="go(-1)"
            >
              <sfl-icon
                aria-hidden="true"
                name="arrowLeft"
                [size]="18"
              />
              <span class="word">{{ t().previous }}</span>
            </button>
            <span
              class="at"
              role="status"
            >
              <sfl-icon
                aria-hidden="true"
                [name]="m.kind === 'video' ? 'video' : 'camera'"
                [size]="18"
              />
              <span class="k-visually-hidden">
                {{ m.kind === 'video' ? t().video : t().photo }}
              </span>
              {{ t().at(at() + 1, items().length) }}
            </span>
            <button
              sflBtn
              type="button"
              [disabled]="at() === items().length - 1"
              (click)="go(1)"
            >
              <span class="word">{{ t().next }}</span>
              <sfl-icon
                aria-hidden="true"
                name="arrowRight"
                [size]="18"
              />
            </button>
          }
          <span class="grow"></span>
          @if (m.videoId) {
            <!-- When the browser does not let the player in -->
            <a
              sflBtn
              variant="ghost"
              target="_blank"
              rel="noopener"
              [href]="'https://youtu.be/' + m.videoId"
            >
              <sfl-icon
                aria-hidden="true"
                name="video"
                [size]="18"
              />
              <span class="word">{{ t().onYouTube }}</span>
            </a>
          } @else {
            <a
              sflBtn
              variant="ghost"
              [href]="isFile(m) ? videoUrl(m) : url(m, 2560)"
              [attr.download]="isFile(m) ? '' : 'sfl-' + m.id + '.webp'"
            >
              <sfl-icon
                aria-hidden="true"
                name="download"
                [size]="18"
              />
              <span class="word">{{ t().download }}</span>
            </a>
          }
          <button
            sflBtn
            variant="ghost"
            type="button"
            (click)="copyLink(m)"
          >
            <sfl-icon
              aria-hidden="true"
              [name]="copied() ? 'check' : 'link'"
              [size]="18"
            />
            <span class="word">{{ copied() ? t().copied : t().copy }}</span>
          </button>
          <button
            sflBtn
            variant="ghost"
            type="button"
            autofocus
            (click)="dialog.close()"
          >
            <sfl-icon
              aria-hidden="true"
              name="close"
              [size]="18"
            />
            <span class="word">{{ t().close }}</span>
          </button>
        </div>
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
  private readonly thumbs =
    viewChildren<ElementRef<HTMLButtonElement>>('thumb');

  protected readonly at = linkedSignal(() => this.start());
  protected readonly item = computed(() => this.items()[this.at()] ?? null);
  protected readonly shown = computed(() =>
    this.items().slice(this.at(), this.at() + 1),
  );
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
  protected readonly tagLink = mediaTagLink;
  protected readonly named = named;
  protected readonly url = mediaUrl;
  protected readonly videoUrl = videoUrl;
  protected readonly motionUrl = motionUrl;
  protected readonly isFile = isVideoFile;
  protected readonly src = mediaSrc;
  protected readonly widths = mediaWidths;

  constructor() {
    effect(() => {
      const { nativeElement } = this.dialog();
      if (!nativeElement.open) nativeElement.showModal?.();
    });
    // A long album: the photo on the screen is in sight in the strip too
    effect(() => {
      this.thumbs()[this.at()]?.nativeElement.scrollIntoView?.({
        block: 'nearest',
        inline: 'center',
      });
    });
  }

  protected alt(i: number) {
    return mediaAlt(this.t(), this.items(), i, {
      people: this.people(),
      tags: this.tags(),
    });
  }

  protected go(step: number) {
    this.at.update(i =>
      Math.min(Math.max(i + step, 0), this.items().length - 1),
    );
  }

  /** A click beside the window lands on the dialog itself; Esc does the same by the keyboard. */
  protected outside({ target }: Event) {
    const { nativeElement } = this.dialog();
    if (target === nativeElement) nativeElement.close();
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
