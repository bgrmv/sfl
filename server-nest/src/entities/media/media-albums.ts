import { seasonStart } from '@sfl/domain';
import type { MediaAlbum } from '@sfl/schemas';
import type { PipelineStage, Types } from 'mongoose';
import type { Game } from '../games/game.schema';
import type { MediaAlbumsQuery } from './media.query';

/** Files of one game, of one day without a game, or of one season without a day (S15.32). */
export interface AlbumRow {
  _id: { gameId?: Types.ObjectId; day?: string; season?: number };
  season: number | null;
  photos: number;
  videos: number;
  hidden: number;
  untagged: number;
  added: Date | null;
  ids: Types.ObjectId[];
}

const countIf = (condition: object) => ({
  $sum: { $cond: [condition, 1, 0] },
});

/** The files come in the order of the album. */
export const ALBUMS: PipelineStage.Group = {
  $group: {
    _id: {
      $switch: {
        branches: [
          { case: { $gt: ['$gameId', null] }, then: { gameId: '$gameId' } },
          {
            case: { $gt: ['$takenAt', null] },
            then: {
              day: { $dateToString: { date: '$takenAt', format: '%Y-%m-%d' } },
            },
          },
        ],
        default: { season: '$season' },
      },
    },
    season: { $first: '$season' },
    photos: countIf({ $ne: ['$kind', 'video'] }),
    videos: countIf({ $eq: ['$kind', 'video'] }),
    hidden: countIf({ $eq: ['$status', 'hidden'] }),
    untagged: countIf({ $eq: [{ $size: { $ifNull: ['$tagIds', []] } }, 0] }),
    added: { $max: '$createdAt' },
    ids: { $push: '$_id' },
  },
};

/** The rest of a game is heavy and says nothing about its album. */
export const ALBUM_GAME = [
  'number',
  'season',
  'status',
  'playedAt',
  'teams',
  'statistics.playerId',
  'statistics.teamId',
  'statistics.isCaptain',
  'metadata.scoreFirstDraft',
  'metadata.scoreSecondDraft',
  'metadata.captainFirstDraft',
].join(' ');

/** With the moment of its last file, for the order only. */
interface Album {
  album: Omit<MediaAlbum, 'items'>;
  added: number;
}
type AlbumGame = Pick<
  Game,
  | 'number'
  | 'season'
  | 'status'
  | 'playedAt'
  | 'teams'
  | 'statistics'
  | 'metadata'
> & { _id: Types.ObjectId };

export function albumsOf(
  rows: readonly AlbumRow[],
  games: readonly AlbumGame[],
): Album[] {
  const byId = new Map(games.map(g => [String(g._id), g]));
  return rows.map(({ _id, ids, added, season, ...counts }) => {
    const gameId = _id.gameId ? String(_id.gameId) : null;
    const game = gameId ? byId.get(gameId) : undefined;
    const album = {
      key: gameId
        ? `game:${gameId}`
        : _id.day
          ? `day:${_id.day}`
          : season
            ? `season:${season}`
            : 'unknown',
      gameId,
      game: game ? gameOf(game) : null,
      season: season ?? null,
      day: game?.playedAt
        ? new Date(game.playedAt).toISOString().slice(0, 10)
        : (_id.day ?? null),
      ...counts,
      ids: ids.map(String),
    };
    return { album, added: added?.getTime() ?? 0 };
  });
}

const gameOf = (game: AlbumGame): MediaAlbum['game'] => ({
  id: String(game._id),
  number: game.number,
  season: game.season,
  status: game.status,
  teams: (game.teams ?? []).map(({ id, name, color }) => ({
    id: String(id),
    name,
    color,
  })),
  statistics: (game.statistics ?? [])
    .filter(s => s.isCaptain)
    .map(s => ({
      playerId: String(s.playerId),
      teamId: String(s.teamId),
      isCaptain: true,
    })),
  metadata: {
    scoreFirstDraft: game.metadata?.scoreFirstDraft,
    scoreSecondDraft: game.metadata?.scoreSecondDraft,
    captainFirstDraft: game.metadata?.captainFirstDraft,
  },
});

/** Without a day an album stands where its season starts; without a year it is always the last. */
export function sortAlbums(
  albums: readonly Album[],
  sort: MediaAlbumsQuery['sort'],
): Album[] {
  const time = ({ album: { day, season } }: Album) =>
    day ? Date.parse(day) : season ? seasonStart(season).getTime() - 1 : null;
  const dir = sort === 'old' ? 1 : -1;
  return [...albums].sort((a, b) => {
    const [x, y] = sort === 'added' ? [a.added, b.added] : [time(a), time(b)];
    if (x !== y) {
      if (x === null) return 1;
      if (y === null) return -1;
      return dir * (x - y);
    }
    return a.album.key < b.album.key ? -1 : 1;
  });
}
