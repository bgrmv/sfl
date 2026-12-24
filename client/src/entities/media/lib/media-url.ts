import type { MediaDTO } from '@sfl/schemas';
import { environment } from '../../../environments/environment';

type Pictured = Pick<MediaDTO, 'id' | 'key' | 'variants'>;

/** The address of a copy of a photo, by its long side; `key` opens one that is not public. */
export const mediaUrl = (
  { id, key }: Pick<MediaDTO, 'id' | 'key'>,
  size = 640,
): string =>
  `${environment.apiUrl}/media/${id}/file?size=${size}${key ? `&key=${key}` : ''}`;

/** Every copy with its real width: the browser takes the one that fits the screen. */
export const mediaSrcset = (photo: Pictured): string =>
  photo.variants.map(v => `${mediaUrl(photo, v.size)} ${v.width}w`).join(', ');

/** The size of the largest copy: the page keeps the place before the photo loads. */
export const mediaBox = ({ variants }: Pictured) =>
  variants.at(-1) ?? { width: 4, height: 3 };
