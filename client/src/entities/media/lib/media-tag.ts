import { gameTag, gameTagSlug } from '@sfl/domain';
import type { MediaDTO } from '@sfl/schemas';

/**
 * The tag every photo and video has by itself (S15.26): `S26/27-43`, without a game `S26/27`; empty
 * when the year is unknown.
 */
export const mediaTag = (m: Pick<MediaDTO, 'season' | 'gameNumber'>): string =>
  gameTag(m.season, m.gameNumber);

/** The page of the same tag: everything of the game, or of the season (S15.29). */
export const mediaTagLink = (
  m: Pick<MediaDTO, 'season' | 'gameNumber'>,
): string[] | null =>
  m.season ? ['/tags', gameTagSlug(m.season, m.gameNumber)] : null;
