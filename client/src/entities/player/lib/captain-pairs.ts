import type { PairSuggestion } from '@sfl/domain';

/** Why a pair is suggested (S10.136): the calendar, meetings, games together, the wait, the drafts. */
export function pairReason(s: PairSuggestion): string {
  if (s.final) return 'Play-off match';
  const met =
    s.meetings === 0
      ? 'Not met yet'
      : s.meetings === 1
        ? 'Met once'
        : `Met ${s.meetings} times`;
  const wait =
    s.waitingSince === null
      ? 'a first game as captain'
      : `waiting since game ${s.waitingSince}`;
  const drafts = s.planned
    ? 'drafts keep alternating to the end of the regular stage'
    : s.rolesBroken
      ? 'one of them repeats the last draft'
      : '';
  const calendar = s.calendar === null ? '' : `Calendar game ${s.calendar}`;
  return [calendar, met, `${s.gamesTogether} games of the two`, wait, drafts]
    .filter(Boolean)
    .join(' · ');
}
