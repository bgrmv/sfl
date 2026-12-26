import { describe, expect, it } from 'vitest';
import { calendarTexts } from './calendar-texts.js';
import {
  GAME_HOURS,
  gamesCalendar,
  gamesCalendarSeasons,
  nextCalendarGame,
  type CalendarGame,
} from './games-calendar.js';

const today = new Date('2026-12-25T10:00:00Z');
const SITE = 'https://league.example';
const games: CalendarGame[] = [
  { season: 2027, number: 1, status: 'published', score: [10, 8] },
  { season: 2027, number: 3, status: 'skipped', reason: 'Storm' },
  { season: 2027, number: 4, status: 'skipped' },
];
const WHEN =
  'Be there by 09:00, the game starts at 09:30. The end is approximate.';
const hours = (day: string, utcHour: number) => ({
  place: 'Dubulti, Jūrmala, Latvia',
  startsAt: `${day}T0${utcHour}:00:00.000Z`,
  endsAt: `${day}T${String(utcHour + 2).padStart(2, '0')}:30:00.000Z`,
});
const events = (at = today) => gamesCalendar(games, at, SITE);

describe('the games for a calendar of a phone (S10.185)', () => {
  it('has every Saturday of the season, one event a week', () => {
    expect(events()).toHaveLength(52);
    expect(events()[0].day).toBe('2026-12-05');
    expect(events().at(-1)?.day).toBe('2027-11-27');
    expect(new Set(events().map(e => e.id)).size).toBe(52);
  });

  it('a played game has its score and the page of the game', () => {
    expect(events()[0]).toEqual({
      id: 'game-2027-1',
      day: '2026-12-05',
      title: 'SFL game 1, 10:8',
      text: `Season S26/27. ${WHEN}`,
      ...hours('2026-12-05', 7),
      url: `${SITE}/games/details/2027/1`,
      kind: 'played',
    });
  });

  it('a published game without a score is still a played game', () => {
    const [first] = gamesCalendar(
      [{ season: 2027, number: 1, status: 'published' }],
      today,
      SITE,
    );
    expect(first).toMatchObject({ title: 'SFL game 1', kind: 'played' });
  });

  it('a skipped week says there is no game, and why when it is known', () => {
    expect(events()[2]).toMatchObject({
      id: 'game-2027-3',
      title: 'No SFL game this Saturday',
      text: 'Season S26/27. Storm',
      kind: 'skipped',
    });
    expect(events()[3].text).toBe('Season S26/27');
    expect(events()[2].url).toBeUndefined();
  });

  it('a past Saturday nobody has published yet looks like any other game', () => {
    expect(events()[1]).toEqual({
      id: 'game-2027-2',
      day: '2026-12-12',
      title: 'SFL game 2',
      text: `Season S26/27. ${WHEN}`,
      ...hours('2026-12-12', 7),
      kind: 'planned',
    });
  });

  it('the hour is the one of Riga, in winter and in summer', () => {
    const of = (day: string) => events().find(e => e.day === day);
    expect(of('2027-03-27')).toMatchObject(hours('2027-03-27', 7));
    expect(of('2027-04-03')).toMatchObject(hours('2027-04-03', 6));
    expect(of('2027-10-30')).toMatchObject(hours('2027-10-30', 6));
    expect(of('2027-11-06')).toMatchObject(hours('2027-11-06', 7));
  });

  it('a skipped week has no hour and no place', () => {
    expect(events()[2]).not.toHaveProperty('startsAt');
    expect(events()[2]).not.toHaveProperty('place');
  });

  it('without the hours and the place every game takes the whole day', () => {
    const [first] = gamesCalendar(games, today, SITE, null);
    expect(first).toMatchObject({ day: '2026-12-05', text: 'Season S26/27' });
    expect(first).not.toHaveProperty('startsAt');
    expect(first).not.toHaveProperty('place');
  });

  it('the next season is there eight weeks before it starts', () => {
    expect(gamesCalendarSeasons(today)).toEqual([2027]);
    expect(gamesCalendarSeasons(new Date('2027-10-08T10:00:00Z'))).toEqual([
      2027,
    ]);
    const autumn = new Date('2027-10-09T10:00:00Z');
    expect(gamesCalendarSeasons(autumn)).toEqual([2027, 2028]);
    expect(events(autumn).map(e => e.day)).toContain('2027-12-04');
  });
});

describe('the next game to add to a calendar', () => {
  const next = (at: string) => nextCalendarGame(games, new Date(at), SITE)?.id;

  it('is today on a Saturday until the game is published', () => {
    expect(next('2026-12-12T21:00:00Z')).toBe('game-2027-2');
    expect(next('2026-12-05T21:00:00Z')).toBe('game-2027-2');
  });

  it('jumps over the skipped weeks', () => {
    expect(next('2026-12-13T10:00:00Z')).toBe('game-2027-5');
  });

  it('is in the next season when the last week of this one is skipped', () => {
    const last: CalendarGame[] = [
      { season: 2027, number: 52, status: 'skipped' },
    ];
    expect(
      nextCalendarGame(last, new Date('2027-11-22T10:00:00Z'), SITE)?.id,
    ).toBe('game-2028-1');
  });
});

describe('the calendar in the language of the subscription (S10.206)', () => {
  const at = (language?: string) =>
    gamesCalendar(games, today, SITE, GAME_HOURS, calendarTexts(language));

  it('Russian and Latvian: the same weeks, other words', () => {
    expect(at('ru')[0]).toMatchObject({
      id: 'game-2027-1',
      title: 'SFL, матч 1, 10:8',
      text: 'Сезон S26/27. Приходите к 09:00, матч начинается в 09:30. Время окончания примерное.',
    });
    expect(at('lv')[0].title).toBe('SFL 1. spēle, 10:8');
    expect(at('ru')[2]).toMatchObject({
      title: 'В эту субботу матча SFL нет',
      // The reason is written by a person and stays as it is
      text: 'Сезон S26/27. Storm',
    });
    expect(at('lv').map(e => e.id)).toEqual(at().map(e => e.id));
    expect(
      nextCalendarGame(games, today, SITE, GAME_HOURS, calendarTexts('lv'))
        ?.title,
    ).toMatch(/^SFL \d+\. spēle$/);
  });

  it('an unknown language is English', () => {
    expect(at('de')).toEqual(events());
    expect(at('toString')).toEqual(events());
  });
});
