import type { PairSuggestion } from '@sfl/domain';
import { PLAYER_TEXTS } from '../i18n';

/** Why a pair is suggested (S10.136): the calendar, meetings, games together, the wait, the drafts. */
export function pairReason(s: PairSuggestion): string {
  const t = PLAYER_TEXTS().pair;
  if (s.final) return t.playoff;
  return [
    s.calendar === null ? '' : t.calendar(s.calendar),
    s.meetings ? t.met(s.meetings) : t.notMet,
    t.games(s.gamesTogether),
    s.waitingSince === null ? t.firstGame : t.waiting(s.waitingSince),
    s.planned ? t.planned : s.rolesBroken ? t.repeats : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
