import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Service, signal } from '@angular/core';
import { FeatureState } from '@shared/config/feature-state';
import { isLanguage, pickLanguage, type Language } from '@shared/i18n';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';
import { PreferencesStore } from './preferences.store';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ResolveEnd, Router } from '@angular/router';

export const LANGUAGE_KEY = 'sfl.language';

const isAdmin = (url: string) => /^\/admin([/?#]|$)/.test(url);

function stored(): Language | null {
  try {
    const value = localStorage.getItem(LANGUAGE_KEY);
    return isLanguage(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Which language the site speaks (S10.202). The page changes at once and whole: first the texts
 * arrive, then the language moves. The choice lives at the account and in this browser. While the flag is off everybody reads English.
 */
@Service()
export class LanguageStore {
  private readonly document = inject(DOCUMENT);
  private readonly flags = inject(FeatureState).flags;
  private readonly preferences = inject(PreferencesStore);
  private readonly inBrowser = signal(stored());

  /** Nothing chosen: the language of the browser. */
  readonly choice = computed(
    (): Language | null =>
      this.preferences.current().language ?? this.inBrowser(),
  );

  /** The admin area is in English until S10.207: shared words and dates must not mix with it. */
  private readonly inAdmin = signal(
    isAdmin(this.document.location?.pathname ?? ''),
  );

  /** What the person asked for, or their browser. */
  readonly wanted = computed((): Language =>
    this.flags().FF_PUBLIC_SHELL_LANGUAGE.enabled && !this.inAdmin()
      ? pickLanguage(this.choice(), navigator.languages ?? [])
      : 'en',
  );

  constructor() {
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe(event => {
        if (!(event instanceof ResolveEnd)) return;
        this.inAdmin.set(isAdmin(event.urlAfterRedirects));
        // Before the page is made: what it reads once is in the right language too
        void this.apply(this.wanted());
      });
    effect(() => void this.apply(this.wanted()));
    // The choice of the account stays in this browser after the sign-out, as the theme does
    effect(() => {
      const { language } = this.preferences.current();
      if (language) this.keepInBrowser(language);
    });
  }

  /** `null`: as in the browser. */
  choose(language: Language | null): void {
    this.keepInBrowser(language);
    if (this.preferences.enabled())
      this.preferences.save({ language }).subscribe({ error: () => undefined });
  }

  /** The choice of this browser alone: a guest, or the account is written by the caller. */
  keepInBrowser(language: Language | null): void {
    this.inBrowser.set(language);
    try {
      if (language) localStorage.setItem(LANGUAGE_KEY, language);
      else localStorage.removeItem(LANGUAGE_KEY);
    } catch {
      // a blocked storage only loses the memory of the choice
    }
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
