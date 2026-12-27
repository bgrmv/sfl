import { isSameDay } from 'date-fns';
import { nextSaturday } from '@shared/lib/dates/saturdays';
import { GAME_TEXTS } from '../i18n';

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

const STAGE_ICONS: Record<GameStage, string> = {
  next: 'flag',
  later: 'calendar',
  missing: 'missing',
  draft: 'pencil',
  review: 'hourglass',
  published: 'check-circle',
  skipped: 'skipped',
};

/** The icon and the words of a stage, in the language of the page. */
export const gameStageLook = (stage: GameStage): GameStageLook => ({
  icon: STAGE_ICONS[stage],
  ...GAME_TEXTS().stages[stage],
});
