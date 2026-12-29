import {
  ChangeDetectionStrategy,
  Component,
  input,
  linkedSignal,
} from '@angular/core';
import type { MediaDTO } from '@sfl/schemas';
import {
  durationText,
  mediaBox,
  mediaSrcset,
  mediaUrl,
} from '../lib/media-url';
import { mediaAlt, type MediaNames, NO_NAMES } from '../lib/media-alt';
import { mediaTag } from '../lib/media-tag';
import { MediaViewerComponent } from './media-viewer.component';
import { MEDIA_TEXTS } from '../i18n';

/**
 * Photos and videos of a game, a player, a tag or the album: the picture with its caption, a click
 * opens it large. Nothing is shown for an empty list except the text of `empty`.
 */
@Component({
  selector: 'sfl-photo-grid',
  imports: [MediaViewerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .grid {
      display: grid;
      gap: var(--sfl-gap);
      /* Two in a row on a phone, more when there is place */
      grid-template-columns: repeat(auto-fill, minmax(min(45%, 150px), 1fr));
    }
    figure {
      margin: 0;
    }
    button {
      position: relative;
      display: block;
      width: 100%;
      padding: 0;
      border: 0;
      border-radius: var(--sfl-radius);
      background: none;
      color: inherit;
      cursor: zoom-in;
    }
    button:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    img {
      display: block;
      width: 100%;
      height: auto;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
    }
    .video {
      position: absolute;
      left: 8px;
      bottom: 8px;
      padding: 2px 8px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      font-size: var(--sfl-fs-sm);
    }
    figcaption {
      margin-top: 4px;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
      overflow-wrap: anywhere;
    }
    .own {
      display: block;
    }
  `,
  template: `
    @if (photos().length) {
      <div class="grid">
        @for (photo of photos(); track photo.id; let i = $index) {
          <figure>
            <button
              type="button"
              [attr.aria-label]="t().open(alt(i))"
              (click)="opened.set(i)"
            >
              <img
                loading="lazy"
                decoding="async"
                sizes="(max-width: 480px) 50vw, 240px"
                [src]="url(photo, 320)"
                [srcset]="srcset(photo)"
                [width]="box(photo).width"
                [height]="box(photo).height"
                [alt]="alt(i)"
              />
              @if (photo.kind === 'video') {
                <span class="video">▶ {{ length(photo) || t().video }}</span>
              } @else if (photo.motion) {
                <span class="video">{{ t().moving }}</span>
              }
            </button>
            @if (photo.caption || tag(photo)) {
              <figcaption>
                {{ photo.caption }}
                @if (tag(photo); as text) {
                  <span class="own">#{{ text }}</span>
                }
              </figcaption>
            }
          </figure>
        }
      </div>
      @if (opened() !== null) {
        <sfl-media-viewer
          [items]="photos()"
          [start]="opened()!"
          [people]="people()"
          [tags]="tags()"
          (closed)="opened.set(null)"
        />
      }
    } @else {
      <p class="k-muted">{{ empty() || t().empty }}</p>
    }
  `,
})
export class PhotoGridComponent {
  readonly photos = input.required<readonly MediaDTO[]>();
  /** Instead of "No photos yet." */
  readonly empty = input('');
  readonly people = input<MediaNames>(NO_NAMES);
  readonly tags = input<MediaNames>(NO_NAMES);
  /** The id of the photo to open at once: a link to one photo. */
  readonly open = input<string | null>(null);

  protected readonly opened = linkedSignal<number | null>(() => {
    const id = this.open();
    const at = id ? this.photos().findIndex(p => p.id === id) : -1;
    return at >= 0 ? at : null;
  });

  protected readonly t = MEDIA_TEXTS;
  protected readonly tag = mediaTag;
  protected readonly url = mediaUrl;
  protected readonly srcset = mediaSrcset;
  protected readonly length = durationText;
  protected readonly box = mediaBox;

  protected alt(i: number) {
    return mediaAlt(this.t(), this.photos(), i, {
      people: this.people(),
      tags: this.tags(),
    });
  }
}
