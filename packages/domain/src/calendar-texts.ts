/** The words of the games in the calendar of a phone, in the languages of the site (S10.206). */
export interface CalendarTexts {
  /** The name of the subscription. */
  name: string;
  season: (label: string) => string;
  game: (number: number) => string;
  noGame: string;
  hours: (gather: string, start: string) => string;
}

const TEXTS = {
  en: {
    name: 'SFL games',
    season: label => `Season ${label}`,
    game: number => `SFL game ${number}`,
    noGame: 'No SFL game this Saturday',
    hours: (gather, start) =>
      `Be there by ${gather}, the game starts at ${start}. The end is approximate.`,
  },
  lv: {
    name: 'SFL spēles',
    season: label => `Sezona ${label}`,
    game: number => `SFL ${number}. spēle`,
    noGame: 'Šajā sestdienā SFL spēles nav',
    hours: (gather, start) =>
      `Ierodieties līdz plkst. ${gather}, spēle sākas plkst. ${start}. Beigu laiks ir aptuvens.`,
  },
  ru: {
    name: 'Матчи SFL',
    season: label => `Сезон ${label}`,
    game: number => `SFL, матч ${number}`,
    noGame: 'В эту субботу матча SFL нет',
    hours: (gather, start) =>
      `Приходите к ${gather}, матч начинается в ${start}. Время окончания примерное.`,
  },
} satisfies Record<string, CalendarTexts>;

export type CalendarLanguage = keyof typeof TEXTS;
export const CALENDAR_LANGUAGES = Object.keys(TEXTS) as CalendarLanguage[];

/** A link of a calendar lives for years: a language the site does not know is English, not an error. */
export const calendarTexts = (language?: unknown): CalendarTexts =>
  TEXTS[CALENDAR_LANGUAGES.find(l => l === language) ?? 'en'];
