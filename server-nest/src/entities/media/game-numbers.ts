import type { MediaDTO } from '@sfl/schemas';
import type { Model } from 'mongoose';
import type { Game } from '../games/game.schema';

/**
 * The numbers of the games go to their photos when they are read (S15.26, ADR 0033): kept with a
 * photo, the number would be wrong as soon as the game gets another one.
 */
export async function withGameNumbers<T extends Pick<MediaDTO, 'gameId'>>(
  games: Model<Game>,
  media: readonly T[],
): Promise<(T & { gameNumber: number | null })[]> {
  const ids = [...new Set(media.flatMap(m => m.gameId ?? []))];
  const found = ids.length
    ? await games
        .find({ _id: { $in: ids } })
        .select('number')
        .lean()
        .exec()
    : [];
  const numbers = new Map(found.map(g => [String(g._id), g.number]));
  return media.map(m => ({
    ...m,
    gameNumber: (m.gameId && numbers.get(m.gameId)) || null,
  }));
}
