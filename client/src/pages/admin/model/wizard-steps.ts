import { FIRST_SEASON, seasonOf, seasonStart } from '@sfl/domain';

/** The only site the link of a game may lead to: the news of the league. */
export const GAME_LINK_HOST = 'sport.kornatovsky.lv';

/** Why the link of a game is refused, or null; an empty link is fine (it is optional). */
export function gameLinkProblem(link: string): string | null {
  const value = link.trim();
  if (!value) return null;
  if (!value.startsWith('https://')) return 'The link starts with https://';
  let host: string;
  try {
    host = new URL(value).hostname;
  } catch {
    return 'This is not a link';
  }
  return host === GAME_LINK_HOST ? null : `The link leads to ${GAME_LINK_HOST}`;
}

export type StepMark = 'ok' | 'error' | 'none';

export interface WizardStepInput {
  /** The week has no game: only the date matters. */
  skipped: boolean;
  /** A Saturday is picked, so the number and the season are known. */
  dated: boolean;
  /** A saved game whose date is not a Saturday. */
  badDate: boolean;
  linkProblem: string | null;
  /** Captains in each of the two teams. */
  captains: readonly number[];
  /** Players in each of the two teams, captains included. */
  squads: readonly number[];
  withoutPosition: number;
  hasMvp: boolean;
  /** Any goal, own goal or assist is entered: a game that ended 0:0 has none, and needs no MVP or goal order. */
  hasScoring: boolean;
  goals: number;
  orderProblems: number;
}

/**
 * The mark of each of the six steps of the wizard: `ok` when the step is done, `error` when it holds
 * a problem that blocks the game, `none` while it is not done yet. Nothing is an error only because
 * it is still empty.
 */
export function wizardStepMarks(i: WizardStepInput): StepMark[] {
  const game: StepMark =
    i.badDate || i.linkProblem ? 'error' : i.dated ? 'ok' : 'none';
  if (i.skipped) return [game, 'none', 'none', 'none', 'none', game];

  const two = (xs: readonly number[], ok: (n: number) => boolean) =>
    xs.length === 2 && xs.every(ok);
  const captains: StepMark = i.captains.some(n => n > 1)
    ? 'error'
    : two(i.captains, n => n === 1)
      ? 'ok'
      : 'none';
  const draft: StepMark = two(i.squads, n => n >= 2) ? 'ok' : 'none';
  const hasPlayers = i.squads.some(n => n > 0);
  const statistics: StepMark =
    hasPlayers && !i.withoutPosition && (i.hasMvp || !i.hasScoring)
      ? 'ok'
      : 'none';
  const order: StepMark =
    i.orderProblems > 0
      ? 'error'
      : i.goals > 0 || (!i.hasScoring && statistics === 'ok')
        ? 'ok'
        : 'none';

  const steps = [game, captains, draft, statistics, order];
  const review: StepMark = steps.includes('error')
    ? 'error'
    : steps.every(m => m === 'ok')
      ? 'ok'
      : 'none';
  return [...steps, review];
}

/**
 * Which of the six steps can be opened: a step opens when every step before it is done, so the
 * captains come before the draft, the draft before the statistics, and so on. The goal order is
 * optional (a game without goals has none), so the review opens once the statistics are done.
 * A skipped week has no squads: the steps 2 to 5 stay closed, the review opens with the date.
 */
export function openSteps(marks: readonly StepMark[], skipped: boolean) {
  const done = (upTo: number) => marks.slice(0, upTo).every(m => m === 'ok');
  if (skipped) return marks.map((_, i) => i === 0 || (i === 5 && done(1)));
  return marks.map((_, i) => (i === 5 ? done(4) : done(i)));
}

const WEEK_MS = 7 * 86_400_000;

/**
 * The day a new game starts on (UTC midnight): the season chosen last time from its first Saturday,
 * else the latest season on its last Saturday up to today.
 */
export function defaultGameDay(today: Date, recent: number | null): Date {
  const day = new Date(
    Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()),
  );
  const latest = seasonOf(day);
  if (
    recent !== null &&
    Number.isInteger(recent) &&
    recent >= FIRST_SEASON &&
    recent < latest
  ) {
    return seasonStart(recent);
  }
  const start = seasonStart(latest).getTime();
  const weeks = Math.floor((day.getTime() - start) / WEEK_MS);
  return new Date(start + Math.max(0, weeks) * WEEK_MS);
}
