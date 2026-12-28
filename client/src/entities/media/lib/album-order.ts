import type { MediaDTO } from '@sfl/schemas';

/** The preview of a game: the chosen one, else the first photo, else the first video (S15.21). */
export const coverOf = (media: readonly MediaDTO[]): MediaDTO | undefined =>
  media.find(m => m.cover) ?? media.find(m => m.kind === 'photo') ?? media[0];

/** The preview goes first, then the videos: a photo can wait behind "+6", a video there is not found. */
export function albumOrder(media: readonly MediaDTO[]): MediaDTO[] {
  const cover = coverOf(media);
  if (!cover) return [];
  const rest = media.filter(m => m !== cover);
  return [
    cover,
    ...rest.filter(m => m.kind === 'video'),
    ...rest.filter(m => m.kind === 'photo'),
  ];
}
