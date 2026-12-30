import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { GameCover } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { MEDIA_TEXTS } from '../i18n';
import { MEDIA_IMAGES, mediaSrc, mediaWidths } from '../lib/media-image';
import { MovingPreviewComponent } from './moving-preview.component';

/**
 * The preview of a game on its card (S15.21), with how much there is in the album. A picture, not a
 * button: the card around it is the link. Its height comes from `--cover-ratio`, the corner of the
 * number of photos from `--count-inset`.
 */
@Component({
  selector: 'sfl-game-cover',
  imports: [MovingPreviewComponent, NgOptimizedImage, ...KIT],
  providers: [MEDIA_IMAGES],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      position: relative;
      display: block;
      overflow: hidden;
      aspect-ratio: var(--cover-ratio, 16 / 9);
      background: var(--sfl-surface-2);
    }
    img {
      /* People stand in the upper part of a tall photo */
      object-fit: cover;
      object-position: 50% 35%;
    }
    .count {
      position: absolute;
      /* Over what the card draws on the photo */
      z-index: 1;
      inset: var(--count-inset, auto 8px 8px auto);
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 3px 8px;
      border-radius: var(--sfl-radius);
      background: rgb(0 0 0 / 72%);
      color: #fff;
      font: 600 var(--sfl-fs-xs) / 1.3 var(--sfl-font-body);
    }
  `,
  template: `
    <!-- Another photo is another <img>: the directive takes its copies once -->
    @for (m of [cover().cover]; track m.id + eager() + sizes()) {
      <img
        fill
        alt=""
        [ngSrc]="src(m)"
        [ngSrcset]="widths(m)"
        [priority]="eager()"
        [sizes]="sizes()"
      />
    }
    @if (cover().cover.motion) {
      <sfl-moving-preview
        *sflFeature="'FF_PUBLIC_MEDIA_MOTION'"
        [media]="cover().cover"
      />
    }
    <span class="count">
      @if (cover().photos) {
        <span class="k-visually-hidden">
          {{ t().photosCount(cover().photos) }}
        </span>
        <sfl-icon
          name="camera"
          aria-hidden="true"
          [size]="14"
        />
        <span aria-hidden="true">{{ cover().photos }}</span>
      }
      @if (cover().videos) {
        <span class="k-visually-hidden">
          {{ t().videosCount(cover().videos) }}
        </span>
        <span aria-hidden="true">▶ {{ cover().videos }}</span>
      }
    </span>
  `,
})
export class GameCoverComponent {
  readonly cover = input.required<GameCover>();
  /** How wide it is on the page, as `sizes` of a picture. */
  readonly sizes = input('(max-width: 560px) 50vw, 320px');
  /** It is in sight when the page opens. */
  readonly eager = input(false);

  protected readonly t = MEDIA_TEXTS;
  protected readonly src = mediaSrc;
  protected readonly widths = mediaWidths;
}
