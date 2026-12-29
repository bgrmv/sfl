import type { VisitRange, VisitSection, VisitsReport } from '@sfl/schemas';
import { dayText } from '@shared/lib/dates';

export const SECTION_NAMES: Readonly<Record<VisitSection, string>> = {
  home: 'Home',
  games: 'Games',
  game: "A game's page",
  players: 'Players',
  player: "A player's page",
  stats: 'Statistics',
  captains: 'Captains',
  compare: 'Compare',
  seasons: 'Seasons',
  calendar: 'Calendar',
  history: 'History',
  media: 'Photo and video',
  tags: 'Tags',
  rules: 'Codex and symbols',
  scoring: 'How points work',
  vote: 'Vote',
  suggest: 'Proposal or complaint',
  releases: 'Release notes',
  privacy: 'Privacy',
  profile: 'My profile',
  notifications: 'Notifications',
};

export const RANGE_NAMES: Readonly<Record<VisitRange, string>> = {
  week: '7 days',
  month: '30 days',
  quarter: '90 days',
  year: '365 days',
};

const MINUTE = 60;
const HOUR = 60 * MINUTE;

/** "45 s", "2 min 5 s", "3 h 10 min". */
export function durationText(seconds: number): string {
  const whole = Math.round(seconds);
  const [big, small, names] =
    whole >= HOUR
      ? [
          Math.floor(whole / HOUR),
          Math.floor((whole % HOUR) / MINUTE),
          ['h', 'min'],
        ]
      : [Math.floor(whole / MINUTE), whole % MINUTE, ['min', 's']];
  if (!big) return `${small} ${names[1]}`;
  return small
    ? `${big} ${names[0]} ${small} ${names[1]}`
    : `${big} ${names[0]}`;
}

export interface VisitBar {
  /** "28 December 2026", of a week its first and last day. */
  readonly when: string;
  readonly opens: number;
}

const WEEK = 7;
/** More bars than this are thinner than a finger can find on a phone. */
const MOST_BARS = 100;

/** A bar for every day, and for every seven days when the days are too many. */
export function barsOf(days: VisitsReport['days']): VisitBar[] {
  if (days.length <= MOST_BARS)
    return days.map(d => ({ when: dayText(d.day), opens: d.opens }));
  const bars: VisitBar[] = [];
  // From the end, so that the last seven days are a whole week
  for (let to = days.length; to > 0; to -= WEEK) {
    const week = days.slice(Math.max(0, to - WEEK), to);
    bars.unshift({
      when: `${dayText(week[0].day)} – ${dayText(week[week.length - 1].day)}`,
      opens: week.reduce((sum, d) => sum + d.opens, 0),
    });
  }
  return bars;
}
