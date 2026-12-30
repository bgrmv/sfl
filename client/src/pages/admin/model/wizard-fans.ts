import { invitedRowId } from '@sfl/domain';
import type { FanOption, GameFan, InvitedPlayer } from '@sfl/schemas';
import type { SelectOption } from '@shared/ui/kit';

/**
 * A fan as the wizard keeps it: the account, the public name and the player, if any.
 * The staff gets the account of a fan, a visitor does not (S13.7).
 */
export type WizardFan = GameFan & { userId: string };

export const FAN_GROUP_RECENT = 'Recent';
export const FAN_GROUP_OTHERS = 'Others';

/**
 * Who may still be chosen as a fan (S10.141, GLOSSARY: Болельщик): the candidates of the server
 * without the players of the squads and those already chosen; Recent first (a fan in the last
 * six months), then Others. The id of an option is the account.
 */
export function fanOptions({
  candidates,
  fans,
  playing,
}: {
  candidates: readonly FanOption[];
  fans: readonly Pick<WizardFan, 'userId'>[];
  /** The ids of the players of the squads. */
  playing: ReadonlySet<string>;
}): SelectOption[] {
  const chosen = new Set(fans.map(f => f.userId));
  const free = candidates.filter(
    c => !chosen.has(c.userId) && !(c.playerId && playing.has(c.playerId)),
  );
  const option = (c: FanOption, group: string): SelectOption => ({
    id: c.userId,
    label: c.label,
    group,
  });
  return [
    ...free.filter(c => c.recent).map(c => option(c, FAN_GROUP_RECENT)),
    ...free.filter(c => !c.recent).map(c => option(c, FAN_GROUP_OTHERS)),
  ];
}

/** The fan an option stands for; `null` when the account is not a candidate. */
export function fanOfOption(
  userId: string,
  candidates: readonly FanOption[],
): WizardFan | null {
  const c = candidates.find(x => x.userId === userId);
  return c ? { userId: c.userId, name: c.label, playerId: c.playerId } : null;
}

/** How the wizard names a chosen fan: the full name of the candidate, else the public name. */
export function fanLabel(
  fan: WizardFan,
  candidates: readonly FanOption[],
): string {
  return candidates.find(c => c.userId === fan.userId)?.label ?? fan.name;
}

/** An invited player as the wizard keeps him (S10.229): the staff knows the account. */
export type WizardInvited = InvitedPlayer & { userId: string };

/**
 * Who may be invited to a friendly game (S10.229, GLOSSARY: Приглашённый игрок): the people of the
 * site who are no players of the league, without those invited already.
 */
export function inviteOptions(
  candidates: readonly FanOption[],
  invited: readonly Pick<WizardInvited, 'userId'>[],
): SelectOption[] {
  const chosen = new Set(invited.map(i => i.userId));
  return candidates
    .filter(c => !c.playerId && !chosen.has(c.userId))
    .map(c => ({ id: c.userId, label: c.label }));
}

/** The invited player an option stands for; `null` for a player of the league. */
export function invitedOfOption(
  userId: string,
  candidates: readonly FanOption[],
): WizardInvited | null {
  const c = candidates.find(x => x.userId === userId);
  return c && !c.playerId
    ? { id: invitedRowId(userId), userId, name: c.label, playerId: null }
    : null;
}
