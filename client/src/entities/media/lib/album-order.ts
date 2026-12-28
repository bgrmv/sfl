import type { MediaDTO } from '@sfl/schemas';

/** The preview of a game: the chosen one, else the first photo, else the first video (S15.21). */
export const coverOf = (media: readonly MediaDTO[]): MediaDTO | undefined =>
  media.find(m => m.cover) ?? media.find(m => m.kind === 'photo') ?? media[0];

/** The preview goes first, the others keep their order. */
export function albumOrder(media: readonly MediaDTO[]): MediaDTO[] {
  const cover = coverOf(media);
  return cover ? [cover, ...media.filter(m => m !== cover)] : [];
}
