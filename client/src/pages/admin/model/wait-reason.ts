import {
  confirmationRefusal,
  isFriendly,
  sendsBack,
  statusAfterConfirmation,
} from '@sfl/domain';
import type { IGameDTO } from '@entities/game';
import { confirmedBy, requiredOf, toCheckOf } from './confirm-queue';
import { closersOf, toCheckText } from './to-check';

/** The required items in one or two words each, for "To finish: captains, goal order". */
const SHORT: Record<string, string> = {
  captains: 'captains',
  squads: 'squads',
  positions: 'positions',
  goalkeepers: 'goalkeepers',
  order: 'goal order',
  halves: 'half-time',
  mvp: 'MVP',
  score: 'final score',
};

/**
 * What a saved game waits for, in a few words (S10.197): what is not filled in, then the open
 * questions, then whose confirmation it needs.
 */
export function waitReason(
  game: IGameDTO,
  { me, canConfirm }: { me: string | undefined; canConfirm: boolean },
): string {
  if (game.status === 'published')
    return isFriendly(game)
      ? 'On the site; counts for nothing'
      : 'Counts in the ratings';
  if (game.status === 'skipped')
    return game.skipReason || 'No game that Saturday';
  if (!game.statistics.length) return 'Squads are not drafted';
  const missing = requiredOf(game).filter(c => !c.ok);
  if (missing.length)
    return `To finish: ${missing.map(c => SHORT[c.id] ?? c.text).join(', ')}`;
  const asked = toCheckOf(game);
  if (asked.total)
    return `Open: ${toCheckText(asked)}. Closed by ${closersOf(game.todos, me)}`;
  if (confirmedBy(game, me)) return 'Another person confirms; you did';

  const refusal = me ? confirmationRefusal(game, me) : null;
  if (refusal === 'status') return 'Not finished in the wizard';
  if (refusal === 'author-first') return 'Its creator confirms first';
  if (!me || !canConfirm)
    return game.status === 'review'
      ? 'Another person confirms'
      : 'Waits for a confirmation';
  if (sendsBack(game, me)) return 'You changed it: send it back';
  return statusAfterConfirmation(game, me) === 'published'
    ? 'Your confirmation publishes it'
    : 'Your confirmation sends it to review';
}
