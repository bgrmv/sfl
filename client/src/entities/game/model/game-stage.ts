import { isSameDay } from 'date-fns';
import { nextSaturday } from '@shared/lib/dates/saturdays';

/**
 * The stage of a game, one word everywhere (S10.145): Next, No game yet, Draft, On review,
 * Published; a passed Saturday without a record and a skipped week as well.
 */
export type GameStage =
  'next' | 'later' | 'missing' | 'draft' | 'review' | 'published' | 'skipped';

export interface GameStageInput {
  /** The game is saved on the server. */
  created: boolean;
  /** Its status in the API, when it is saved. */
  status: string;
  /** Its Saturday; null when not chosen yet. */
  day: Date | null;
  today: Date;
}

export function gameStage(i: GameStageInput): GameStage {
  if (i.created) {
    if (i.status === 'published') return 'published';
    if (i.status === 'review') return 'review';
    if (i.status === 'skipped') return 'skipped';
    return 'draft';
  }
  if (!i.day) return 'next';
  const next = nextSaturday(i.today);
  if (isSameDay(i.day, next)) return 'next';
  return i.day > next ? 'later' : 'missing';
}

export interface GameStageLook {
  /** A name of `sfl-icon`. */
  icon: string;
  label: string;
  /** What the stage means and what comes next. */
  hint: string;
}

export const GAME_STAGES: Record<GameStage, GameStageLook> = {
  next: {
    icon: 'flag',
    label: 'Next',
    hint: 'The next game day: the game is not created yet',
  },
  later: {
    icon: 'calendar',
    label: 'No game yet',
    hint: 'A Saturday after the next one: the game is not created yet',
  },
  missing: {
    icon: 'missing',
    label: 'No record',
    hint: 'A passed Saturday without a saved game',
  },
  draft: {
    icon: 'pencil',
    label: 'Draft',
    hint: "Being filled; the creator's Confirm sends it to review",
  },
  review: {
    icon: 'hourglass',
    label: 'On review',
    hint: 'Waits for the confirmation of another person, which publishes it',
  },
  published: {
    icon: 'check-circle',
    label: 'Published',
    hint: 'Counts in the ratings; revoke it to change it',
  },
  skipped: {
    icon: 'skipped',
    label: 'Skipped',
    hint: 'No game this week: outside every rating',
  },
};
