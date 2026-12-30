import type { InvitedPlayer } from '@sfl/schemas';

/**
 * The names of the players with the invited ones of the games (S10.229): these are not in the list
 * of the league, the game brings their names itself.
 */
export function withInvitedNames(
  names: ReadonlyMap<string, string>,
  games: readonly { invited?: readonly InvitedPlayer[] | null }[],
): ReadonlyMap<string, string> {
  const invited = games.flatMap(g => g.invited ?? []);
  if (!invited.length) return names;
  return new Map([...invited.map(i => [i.id, i.name] as const), ...names]);
}
