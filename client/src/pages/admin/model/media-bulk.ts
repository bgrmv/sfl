import { parseTagList } from '@sfl/domain';
import type { MediaBulkInput, MediaDTO } from '@sfl/schemas';

/** What is chosen for many photos at once; `keep` leaves the field of every photo as it is. */
export interface BulkChoice {
  /** The end year, `unknown` or `keep`. */
  season: string;
  /** The id of a game, `none` or `keep`. */
  game: string;
  players: readonly string[];
  /** Tags by commas. */
  tags: string;
}

export const EMPTY_BULK: BulkChoice = {
  season: 'keep',
  game: 'keep',
  players: [],
  tags: '',
};

/** The request of the choice: players and tags are added, nothing that was there is lost (S15.10). */
export function bulkInput(
  ids: readonly string[],
  choice: BulkChoice,
  status?: MediaDTO['status'],
): MediaBulkInput {
  const { season, game, players, tags } = choice;
  const { labels } = parseTagList(tags);
  return {
    ids: [...ids],
    // The season of a game is the game's own: with a game chosen there is nothing to say
    ...(season === 'keep' || (game !== 'keep' && game !== 'none')
      ? {}
      : { season: season === 'unknown' ? null : Number(season) }),
    ...(game === 'keep' ? {} : { gameId: game === 'none' ? null : game }),
    ...(players.length ? { addPlayerIds: [...players] } : {}),
    ...(labels.length ? { addTags: labels } : {}),
    ...(status ? { status } : {}),
  };
}

export const hasChoice = (choice: BulkChoice) =>
  Object.keys(bulkInput([], choice)).length > 1;

/** `1.5 GB`, `340 MB`. */
export function space(bytes: number): string {
  const mb = bytes / 1024 / 1024;
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.ceil(mb)} MB`;
}
