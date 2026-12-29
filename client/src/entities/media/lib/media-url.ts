import type { MediaDTO } from '@sfl/schemas';
import { environment } from '../../../environments/environment';

/** The address of a copy of a photo, by its long side; `key` opens one that is not public. */
export const mediaUrl = (
  { id, key }: Pick<MediaDTO, 'id' | 'key'>,
  size = 640,
): string =>
  `${environment.apiUrl}/media/${id}/file?size=${size}${key ? `&key=${key}` : ''}`;

/** A video that is a file of this site, not of YouTube (S15.20). */
export const isVideoFile = (m: Pick<MediaDTO, 'kind' | 'source'>) =>
  m.kind === 'video' && m.source === 'upload';

export const videoUrl = ({ id, key }: Pick<MediaDTO, 'id' | 'key'>): string =>
  `${environment.apiUrl}/media/${id}/video${key ? `?key=${key}` : ''}`;

export const motionUrl = ({ id, key }: Pick<MediaDTO, 'id' | 'key'>): string =>
  `${environment.apiUrl}/media/${id}/motion${key ? `?key=${key}` : ''}`;

/** `1:05`; empty for what has no length known: a photo, a video of YouTube. */
export function durationText({ duration }: Pick<MediaDTO, 'duration'>): string {
  if (!duration) return '';
  const minutes = Math.floor(duration / 60);
  return `${minutes}:${String(duration % 60).padStart(2, '0')}`;
}
