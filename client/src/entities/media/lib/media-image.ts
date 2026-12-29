import { IMAGE_LOADER, type ImageLoaderConfig } from '@angular/common';
import type { MediaDTO } from '@sfl/schemas';
import { mediaUrl } from './media-url';

type Pictured = Pick<MediaDTO, 'id' | 'key' | 'variants'>;

/** The copies as `ngSrcset` takes them, by their real widths: a tall photo is narrower than its size. */
export const mediaWidths = ({ variants }: Pictured): string =>
  variants.map(v => `${v.width}w`).join(', ') || '1280w';

/**
 * `ngSrc` of a photo, for `mediaLoader` alone (S15.29): the id, the key and the copies as
 * `width:size`. A string and not `loaderParams`: those may not change, and a photo that was marked
 * or tagged is another object.
 */
export const mediaSrc = ({ id, key, variants }: Pictured): string =>
  [id, key ?? '', ...variants.map(v => `${v.width}:${v.size}`)].join(' ');

/** `NgOptimizedImage` asks for a width, the site keeps copies by the long side. */
export function mediaLoader({ src, width }: ImageLoaderConfig): string {
  const [id, key, ...copies] = src.split(' ');
  const size = width
    ? copies
        .map(copy => copy.split(':').map(Number))
        .find(([wide]) => wide >= width)?.[1]
    : undefined;
  return mediaUrl({ id, key }, size ?? 1280);
}

export const MEDIA_IMAGES = { provide: IMAGE_LOADER, useValue: mediaLoader };
