import { signal, type Signal } from '@angular/core';

/** The languages of the site (S10.15); English is the source of every text. */
export const LANGUAGES = ['en', 'lv', 'ru'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Each language calls itself: who does not read the page still finds their own. */
export const LANGUAGE_NAMES: Readonly<Record<Language, string>> = {
  en: 'English',
  lv: 'Latviešu',
  ru: 'Русский',
};

export const isLanguage = (value: unknown): value is Language =>
  LANGUAGES.includes(value as Language);

/** The choice of the person, else the first language of the browser that the site has, else English. */
export function pickLanguage(
  choice: Language | null,
  browser: readonly string[],
): Language {
  if (choice) return choice;
  // "lv-LV" is Latvian: only the primary part of the tag counts (RFC 5646)
  return (
    browser.map(tag => tag.toLowerCase().split('-')[0]).find(isLanguage) ?? 'en'
  );
}

const shown = signal<Language>('en');

/**
 * The language on the page. Not a service: dates, numbers and the order of names are plain
 * functions, and a template that calls them follows this signal. Only `LanguageStore` changes it,
 * once the texts have arrived.
 */
export const language: Signal<Language> = shown.asReadonly();

export function showLanguage(next: Language): void {
  shown.set(next);
}
