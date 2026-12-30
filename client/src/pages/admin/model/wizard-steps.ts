import { FIRST_SEASON, isGameDay, seasonOf, seasonStart } from '@sfl/domain';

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
  /** Teams and halves without exactly one goalkeeper (P-10, S10.130); 0 before S26/27. */
  goalkeeperProblems: number;
  /** Any goal, own goal or assist is entered: a game that ended 0:0 has none, and needs no MVP or goal order. */
  hasScoring: boolean;
  goals: number;
  /** A friendly game has no goal order (S10.228): the step is not there, nothing waits for it. */
  noOrder?: boolean;
  orderProblems: number;
  /** The story of the game is written (S10.128): an optional step. */
  story: boolean;
  /** Photos or videos of the game are there (S15.8), an optional step; absent: there is no such step. */
  media?: boolean;
}

/**
 * The mark of each step of the wizard, seven or eight with Media: `ok` when the step is done, `error` when it holds
 * a problem that blocks the game, `none` while it is not done yet. Nothing is an error only because
 * it is still empty. The story (S10.128) is optional: the review does not wait for it.
 */
export function wizardStepMarks(i: WizardStepInput): StepMark[] {
  const game: StepMark =
    i.badDate || i.linkProblem ? 'error' : i.dated ? 'ok' : 'none';
  const media: StepMark[] =
    i.media === undefined ? [] : [i.media && !i.skipped ? 'ok' : 'none'];
  if (i.skipped) {
    return [game, 'none', 'none', 'none', 'none', 'none', ...media, game];
  }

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
    hasPlayers && !i.withoutPosition && !i.goalkeeperProblems ? 'ok' : 'none';
  const order: StepMark = i.noOrder
    ? 'ok'
    : i.orderProblems > 0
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
  const story: StepMark = i.story ? 'ok' : 'none';
  return [...steps, story, ...media, review];
}

/**
 * Which of the steps can be opened: a step opens when every step before it is done, so the
 * captains come before the draft, the draft before the statistics, and so on. The positions are
 * not waited for (owner 2026-12-21): the draft goes on with some of them empty, without a
 * question, and only the publication needs them all. The goal order is optional (a game without
 * goals has none), so the story, the media and the review open with it.
 * A skipped week has no squads: all steps between stay closed, the review opens with the date.
 */
export function openSteps(marks: readonly StepMark[], skipped: boolean) {
  const STATISTICS = 3;
  const done = (upTo: number) =>
    marks
      .slice(0, upTo)
      .every((m, i) => m === 'ok' || (i === STATISTICS && m !== 'error'));
  const review = marks.length - 1;
  if (skipped) return marks.map((_, i) => i === 0 || (i === review && done(1)));
  return marks.map((_, i) => (i >= 5 ? done(4) : done(i)));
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

/**
 * The day a new friendly game opens on (S10.231): today, or tomorrow when today is a Saturday; in a
 * past season the last day of December, the usual New Year game.
 */
export function defaultFriendlyDay(today: Date, recent: number | null): Date {
  let day = new Date(
    Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()),
  );
  let away = 1;
  if (recent !== null && recent >= FIRST_SEASON && recent < seasonOf(day)) {
    day = new Date(Date.UTC(recent - 1, 11, 31));
    away = -1;
  }
  return isGameDay(day) ? new Date(day.getTime() + away * (WEEK_MS / 7)) : day;
}
