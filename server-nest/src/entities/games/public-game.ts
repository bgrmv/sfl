import type { GameDTO, GameFan, InvitedPlayer } from '@sfl/schemas';

/**
 * What everybody may read of a game (S13.7): a list of the allowed fields, so a new field stays
 * private until it is written here. The rest is for the people who work with games: who filled
 * and confirmed it, the note of the staff, the to-do list, the ids of accounts.
 */
const PUBLIC_FIELDS = [
  'id',
  'kind',
  'look',
  'number',
  'season',
  'playedAt',
  'status',
  'teams',
  'statistics',
  'events',
  'halfTimeAfter',
  'kornatovskyLink',
  'kornatovskyNote',
  'description',
  'storyAuthor',
  'storyAuthorPlayerId',
  'storyAuthorFan',
  'storyAuthorDeceased',
  'tagIds',
  'metadata',
] as const satisfies readonly (keyof GameDTO)[];

export function publicGame(game: object) {
  const json = game as Record<string, unknown>;
  const invited = json.invited as InvitedPlayer[] | undefined;
  const fans = json.fans as GameFan[] | undefined;
  return {
    ...Object.fromEntries(
      PUBLIC_FIELDS.filter(field => json[field] !== undefined).map(field => [
        field,
        json[field],
      ]),
    ),
    // The names without the accounts
    ...(invited && {
      invited: invited.map(({ id, name, playerId, deceased }) => ({
        id,
        name,
        playerId,
        ...(deceased ? { deceased } : {}),
      })),
    }),
    ...(fans && {
      fans: fans.map(({ name, playerId, deceased }) => ({
        name,
        playerId,
        ...(deceased ? { deceased } : {}),
      })),
    }),
  };
}
