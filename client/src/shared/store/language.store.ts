import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Service, signal } from '@angular/core';
import { FeatureState } from '@shared/config/feature-state';
import { pickLanguage, type Language } from '@shared/i18n';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';

/**
 * Which language the site speaks (S10.202). The page changes at once and whole: first the texts
 * arrive, then the language moves. While the flag is off everybody reads English.
 */
@Service()
export class LanguageStore {
  private readonly document = inject(DOCUMENT);
  private readonly flags = inject(FeatureState).flags;
  private readonly chosen = signal<Language | null>(null);

  /** What the person asked for, or their browser. */
  readonly wanted = computed((): Language =>
    this.flags().FF_SHELL_LANGUAGE.enabled
      ? pickLanguage(this.chosen(), navigator.languages ?? [])
      : 'en',
  );

  constructor() {
    effect(() => void this.apply(this.wanted()));
  }

  choose(language: Language): void {
    this.chosen.set(language);
  }

  /** For the start of the application: the first screen is already in the right language. */
  ready(): Promise<void> {
    return this.apply(this.wanted());
  }

  private async apply(next: Language): Promise<void> {
    try {
      await loadTexts(next);
    } catch {
      // No connection: the page stays readable in the language it has
      return;
    }
    // Two quick choices: the texts of the first may come last
    if (next !== this.wanted()) return;
    showLanguage(next);
    this.document.documentElement.lang = next;
  }
}
