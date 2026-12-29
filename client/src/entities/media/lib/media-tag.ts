import { gameTag } from '@sfl/domain';
import type { MediaDTO } from '@sfl/schemas';

/**
 * The tag every photo and video has by itself (S15.26): `S26/27-43`, without a game `S26/27`; empty
 * when the year is unknown.
 */
export const mediaTag = (m: Pick<MediaDTO, 'season' | 'gameNumber'>): string =>
  gameTag(m.season, m.gameNumber);
