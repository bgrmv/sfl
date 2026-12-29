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
  year: '52 weeks',
};

const MINUTE = 60;
const HOUR = 60 * MINUTE;

/** "45 s", "2 min 5 s", "3 h 10 min", "52 h". */
export function durationText(seconds: number): string {
  const whole = Math.round(seconds);
  if (whole < MINUTE) return `${whole} s`;
  // Minutes beside many hours say nothing
  if (whole >= 10 * HOUR) return `${Math.round(whole / HOUR)} h`;
  const [unit, big, small] =
    whole < HOUR ? [MINUTE, 'min', 's'] : [HOUR, 'h', 'min'];
  const rest = Math.floor((whole % unit) / (unit / 60));
  const text = `${Math.floor(whole / unit)} ${big}`;
  return rest ? `${text} ${rest} ${small}` : text;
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
  return Array.from({ length: Math.ceil(days.length / WEEK) }, (_, i) => {
    const week = days.slice(i * WEEK, (i + 1) * WEEK);
    return {
      when: `${dayText(week[0].day)} – ${dayText(week[week.length - 1].day)}`,
      opens: week.reduce((sum, d) => sum + d.opens, 0),
    };
  });
}
