import { calendarTexts, type CalendarTexts } from './calendar-texts.js';
import { saturdaysOfSeason, seasonLabel, seasonOf } from './season-calendar.js';
import { seasonSchedule } from './season-schedule.js';

/** What everybody may know about a game: a draft or a game on review is never passed here. */
export interface CalendarGame {
  season: number;
  number: number;
  status: 'published' | 'skipped';
  score?: readonly [number, number];
  /** The public reason of a skipped week. */
  reason?: string;
}

/** Where and when the league plays, by the clock of `timeZone`. */
export interface GameHours {
  place: string;
  /** When everybody is on the pitch. */
  gather: string;
  start: string;
  /** Not a rule of the league: a calendar has to be given some end. */
  approximateEnd: string;
  timeZone: string;
}

/**
 * The owner, 2026-12-26. Everybody sees it, on the Calendar page and in the subscription.
 * `null` takes the hour and the place off both: a game is a whole day again.
 */
export const GAME_HOURS: GameHours | null = {
  place: 'Dubulti, Jūrmala, Latvia',
  gather: '09:00',
  start: '09:30',
  approximateEnd: '11:30',
  timeZone: 'Europe/Riga',
};

/** A Saturday in the calendar of a person (GLOSSARY: Подписка на игры). No names of people. */
export interface CalendarEvent {
  /** The same for the same week for ever: a calendar replaces the event instead of adding one. */
  id: string;
  /** The calendar day, `2026-12-26`. */
  day: string;
  title: string;
  text: string;
  /** The gathering and the approximate end, moments in UTC; without them the event is a whole day. */
  startsAt?: string;
  endsAt?: string;
  place?: string;
  /** The page of a published game. */
  url?: string;
  kind: 'played' | 'planned' | 'skipped';
}

const AHEAD_MS = 8 * 7 * 86_400_000;

/** The season of today, and the next one from eight weeks before its first Saturday. */
export function gamesCalendarSeasons(today: Date): number[] {
  const now = seasonOf(today);
  const ahead = seasonOf(new Date(today.getTime() + AHEAD_MS));
  return now === ahead ? [now] : [now, ahead];
}

/** The moment of an hour of the clock of a zone. The clocks change on Sundays, never on a game day. */
function momentOf(day: string, time: string, timeZone: string): string {
  const asUtc = new Date(`${day}T${time}:00Z`);
  const offset = new Intl.DateTimeFormat('en', {
    timeZone,
    timeZoneName: 'longOffset',
  })
    .formatToParts(asUtc)
    .find(p => p.type === 'timeZoneName')?.value;
  const [, sign, h, m] = /GMT([+-])(\d\d):(\d\d)/.exec(offset ?? '') ?? [];
  const minutes = sign ? Number(`${sign}1`) * (Number(h) * 60 + Number(m)) : 0;
  return new Date(asUtc.getTime() - minutes * 60_000).toISOString();
}

function eventOf(
  season: number,
  number: number,
  day: string,
  game: CalendarGame | undefined,
  site: string,
  hours: GameHours | null,
  t: CalendarTexts,
): CalendarEvent {
  const id = `game-${season}-${number}`;
  const text = t.season(seasonLabel(season));
  if (game?.status === 'skipped') {
    return {
      id,
      day,
      title: t.noGame,
      text: game.reason ? `${text}. ${game.reason}` : text,
      kind: 'skipped',
    };
  }
  const title = t.game(number);
  const when = hours
    ? {
        text: `${text}. ${t.hours(hours.gather, hours.start)}`,
        place: hours.place,
        startsAt: momentOf(day, hours.gather, hours.timeZone),
        endsAt: momentOf(day, hours.approximateEnd, hours.timeZone),
      }
    : { text };
  if (!game) return { id, day, title, ...when, kind: 'planned' };
  return {
    id,
    day,
    title: game.score ? `${title}, ${game.score.join(':')}` : title,
    ...when,
    url: `${site}/games/details/${season}/${number}`,
    kind: 'played',
  };
}

const find = (games: readonly CalendarGame[], season: number, number: number) =>
  games.find(g => g.season === season && g.number === number);

/** Every Saturday of the seasons of the subscription, the oldest first. */
export function gamesCalendar(
  games: readonly CalendarGame[],
  today: Date,
  site: string,
  hours: GameHours | null = GAME_HOURS,
  t: CalendarTexts = calendarTexts(),
): CalendarEvent[] {
  return gamesCalendarSeasons(today).flatMap(season =>
    saturdaysOfSeason(season).map((saturday, i) =>
      eventOf(
        season,
        i + 1,
        saturday.toISOString().slice(0, 10),
        find(games, season, i + 1),
        site,
        hours,
        t,
      ),
    ),
  );
}

/** The next game of the schedule: today or later, not skipped and not published. */
export function nextCalendarGame(
  games: readonly CalendarGame[],
  today: Date,
  site: string,
  hours: GameHours | null = GAME_HOURS,
  t: CalendarTexts = calendarTexts(),
): CalendarEvent | null {
  for (const season of gamesCalendarSeasons(today)) {
    const week = seasonSchedule(
      season,
      games
        .filter(g => g.season === season)
        .map(g => ({ number: g.number, status: g.status, statistics: 0 })),
      today,
    ).find(w => w.next);
    if (week)
      return eventOf(season, week.number, week.day, undefined, site, hours, t);
  }
  return null;
}
