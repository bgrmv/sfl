import type { NoteHints } from '@sfl/domain';
import { dayLabel } from '@features/game-note';

export interface Found {
  readonly text: string;
  /** Worth a look: a name nobody has, a date of another day. */
  readonly warn?: boolean;
}

const many = (n: number, one: string, other = `${one}s`) =>
  `${n} ${n === 1 ? one : other}`;

/** What the note seems to say, as chips (S10.40); `day` is the Saturday of the page. */
export function noteFound(hints: NoteHints, day: string): Found[] {
  const out: Found[] = [];
  if (hints.date && hints.date !== day)
    out.push({ text: `Another date: ${dayLabel(hints.date)}`, warn: true });
  if (hints.teams.length)
    out.push({
      text: `${many(hints.teams.length, 'team')}: ${hints.teams.join(', ')}`,
    });
  if (hints.score) out.push({ text: `Score ${hints.score.join(':')}` });
  if (hints.players) out.push({ text: many(hints.players, 'player') });
  if (hints.goals !== null) out.push({ text: many(hints.goals, 'goal') });
  if (hints.assists !== null) out.push({ text: many(hints.assists, 'assist') });
  if (hints.ownGoals) out.push({ text: many(hints.ownGoals, 'own goal') });
  if (hints.mvp) out.push({ text: `MVP: ${hints.mvp}` });
  if (hints.unknown.length)
    out.push({
      text: `${many(hints.unknown.length, 'name')} not in the list: ${hints.unknown.join(', ')}`,
      warn: true,
    });
  return out;
}
