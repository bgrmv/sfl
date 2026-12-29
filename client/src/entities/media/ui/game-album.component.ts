import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import type { MediaDTO } from '@sfl/schemas';
import { MEDIA_TEXTS } from '../i18n';
import { albumOrder } from '../lib/album-order';
import { MEDIA_IMAGES, mediaSrc, mediaWidths } from '../lib/media-image';
import { durationText } from '../lib/media-url';
import { KIT } from '@shared/ui/kit';
import { MovingPreviewComponent } from './moving-preview.component';
import { mediaAlt, type MediaNames, named, NO_NAMES } from '../lib/media-alt';
import { MarkedPeopleComponent } from './marked-people.component';
import { MediaViewerComponent } from './media-viewer.component';

/** The preview and four more; the rest is behind the last tile. */
const TILES = 5;

/**
 * The album of a game (S15.21): the preview large, the next photos and videos beside it, on a phone
 * under it; a press opens the viewer with the whole album. Nothing is drawn for an empty one.
 */
@Component({
  selector: 'sfl-game-album',
  imports: [
    MarkedPeopleComponent,
    MediaViewerComponent,
    MovingPreviewComponent,
    NgOptimizedImage,
    ...KIT,
  ],
  providers: [MEDIA_IMAGES],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    .album {
      display: grid;
      gap: 6px;
      grid-template-columns: repeat(var(--small), minmax(0, 1fr));
      border-radius: var(--sfl-radius);
      overflow: hidden;
    }
    button {
      position: relative;
      display: block;
      width: 100%;
      min-width: 0;
      padding: 0;
      border: 0;
      overflow: hidden;
      background: var(--sfl-surface-2);
      color: #fff;
      cursor: zoom-in;
      aspect-ratio: 1;
    }
    button:first-child {
      grid-column: 1 / -1;
      aspect-ratio: 4 / 3;
    }
    button:focus-visible {
      outline: 3px solid var(--sfl-accent);
      outline-offset: -3px;
    }
    img {
      object-fit: cover;
      object-position: 50% 35%;
      transition: transform 0.3s;
    }
    button:hover img {
      transform: scale(1.03);
    }
    .play {
      position: absolute;
      inset: 0;
      width: 44px;
      height: 44px;
      margin: auto;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: rgb(0 0 0 / 60%);
      font-size: 18px;
    }
    button:first-child .play {
      width: 72px;
      height: 72px;
      font-size: 28px;
    }
    .length {
      position: absolute;
      top: 8px;
      right: 8px;
      padding: 2px 6px;
      border-radius: var(--sfl-radius);
      background: rgb(0 0 0 / 72%);
      font: 600 var(--sfl-fs-xs) / 1.3 var(--sfl-font-body);
    }
    .more {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      background: rgb(0 0 0 / 60%);
      font: 700 var(--sfl-fs-h2) var(--sfl-font-head);
    }
    sfl-marked-people {
      position: absolute;
      left: 8px;
      bottom: 8px;
    }
    .one button:first-child {
      aspect-ratio: 16 / 10;
    }
    @container (min-width: 640px) {
      .album {
        aspect-ratio: 2 / 1;
        grid-template-columns: 2fr 1fr 1fr;
        grid-template-rows: repeat(2, minmax(0, 1fr));
      }
      button,
      button:first-child,
      .one button:first-child {
        height: 100%;
        aspect-ratio: auto;
      }
      button:first-child {
        grid-area: 1 / 1 / -1 / 2;
      }
      .one {
        aspect-ratio: 16 / 8;
        grid-template: minmax(0, 1fr) / minmax(0, 1fr);
      }
      .two {
        grid-template: minmax(0, 1fr) / repeat(2, minmax(0, 1fr));
      }
      .three {
        grid-template-columns: 2fr 1fr;
      }
      /* Four: the second one is as wide as the two under it */
      .four button:nth-child(2) {
        grid-column: 2 / -1;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      img {
        transition: none;
      }
      button:hover img {
        transform: none;
      }
    }
  `,
  template: `
    @if (tiles().length) {
      <div
        class="album"
        [class]="look()"
        [style.--small]="tiles().length > 1 ? tiles().length - 1 : 1"
      >
        @for (m of tiles(); track m.id; let i = $index) {
          <button
            type="button"
            [attr.aria-label]="
              $last && hidden() ? t().openAll(items().length) : t().open(alt(i))
            "
            (click)="opened.set(i)"
          >
            <!-- Apart: how it loads is settled once for an <img>, and the order may change -->
            @if (i) {
              <img
                fill
                sizes="(max-width: 700px) 33vw, 300px"
                [ngSrc]="src(m)"
                [ngSrcset]="widths(m)"
                [alt]="alt(i)"
              />
            } @else {
              <img
                fill
                priority
                sizes="(max-width: 700px) 100vw, 620px"
                [ngSrc]="src(m)"
                [ngSrcset]="widths(m)"
                [alt]="alt(i)"
              />
            }
            @if (!i && m.motion) {
              <sfl-moving-preview
                *sflFeature="'FF_PUBLIC_MEDIA_MOTION'"
                [media]="m"
              />
            }
            @if ($last && hidden()) {
              <span
                class="more"
                aria-hidden="true"
              >
                +{{ hidden() + 1 }}
              </span>
            } @else if (m.kind === 'video') {
              <span
                class="play"
                aria-hidden="true"
              >
                ▶
              </span>
              @if (length(m); as text) {
                <span class="length">{{ text }}</span>
              }
            } @else if (m.motion) {
              <span class="length">{{ t().moving }}</span>
            }
            @if (!($last && hidden())) {
              <sfl-marked-people [people]="named(m.playerIds, people())" />
            }
          </button>
        }
      </div>
      @if (opened() !== null) {
        <sfl-media-viewer
          [items]="items()"
          [start]="opened()!"
          [people]="people()"
          [tags]="tags()"
          (closed)="opened.set(null)"
        />
      }
    }
  `,
})
export class GameAlbumComponent {
  /** The photos and videos of the game, in the order they were taken. */
  readonly media = input.required<readonly MediaDTO[]>();
  readonly people = input<MediaNames>(NO_NAMES);
  readonly tags = input<MediaNames>(NO_NAMES);

  protected readonly opened = signal<number | null>(null);
  protected readonly items = computed(() => albumOrder(this.media()));
  protected readonly tiles = computed(() => this.items().slice(0, TILES));
  /** How many do not fit beside the last tile. */
  protected readonly hidden = computed(
    () => this.items().length - this.tiles().length,
  );
  protected readonly look = computed(
    () => ['', 'one', 'two', 'three', 'four'][this.tiles().length] ?? '',
  );

  protected readonly t = MEDIA_TEXTS;
  protected readonly src = mediaSrc;
  protected readonly widths = mediaWidths;
  protected readonly named = named;
  protected readonly length = durationText;

  protected alt(i: number) {
    return mediaAlt(this.t(), this.items(), i, {
      people: this.people(),
      tags: this.tags(),
    });
  }
}
