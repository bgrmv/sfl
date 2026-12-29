import type { MediaDTO } from '@sfl/schemas';

/** The preview of a game: the chosen one, else the first photo, else the first video (S15.21). */
export const coverOf = (media: readonly MediaDTO[]): MediaDTO | undefined =>
  media.find(m => m.cover) ?? media.find(m => m.kind === 'photo') ?? media[0];

/** The order the server gives the album of a game in: the numbered first, the rest by time (S15.24). */
export const byPlace = (media: readonly MediaDTO[]): MediaDTO[] => {
  const time = (m: MediaDTO) => Date.parse(m.takenAt ?? m.createdAt ?? '') || 0;
  return [...media].sort(
    (a, b) =>
      (a.place ?? Infinity) - (b.place ?? Infinity) ||
      time(a) - time(b) ||
      (a.id < b.id ? -1 : 1),
  );
};

/**
 * The preview goes first. The order a person chose is kept after it; without one the videos come
 * next: a photo can wait behind "+6", a video there is not found.
 */
export function albumOrder(media: readonly MediaDTO[]): MediaDTO[] {
  const cover = coverOf(media);
  if (!cover) return [];
  const rest = media.filter(m => m !== cover);
  if (media.some(m => m.place)) return [cover, ...rest];
  return [
    cover,
    ...rest.filter(m => m.kind === 'video'),
    ...rest.filter(m => m.kind === 'photo'),
  ];
}
