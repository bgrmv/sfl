import { gameTags } from '@sfl/domain';
import type { MediaDTO } from '@sfl/schemas';

/**
 * The tags every photo and video has by itself (S15.34): the season `S26/27`, then the season with
 * the game `S26/27-43`; none when the year is unknown. The link opens everything with the same tag.
 */
export const mediaTags = (m: Pick<MediaDTO, 'season' | 'gameNumber'>) =>
  gameTags(m.season, m.gameNumber).map(({ label, slug }) => ({
    label,
    link: ['/tags', slug],
  }));
