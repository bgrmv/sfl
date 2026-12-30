import type { InvitedPlayer } from '@sfl/schemas';
import type { TPlayerFinal } from '@entities/player';

/**
 * The invited players of a friendly game (S10.229) as the form sees people of the squads: the id of
 * the row, the name and the account. They are no players of the league, so they are made here and
 * never put into its list.
 */
export function invitedAsPlayers(
  invited: readonly InvitedPlayer[] | undefined,
): TPlayerFinal[] {
  return (invited ?? []).map(
    ({ id, name, userId }) =>
      ({
        id,
        displayName: name,
        invited: true,
        user: { id: userId },
      }) as unknown as TPlayerFinal,
  );
}
