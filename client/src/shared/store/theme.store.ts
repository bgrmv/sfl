import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Service, signal } from '@angular/core';
import { FeatureState } from '@shared/config/feature-state';
import { PreferencesStore } from './preferences.store';

export const THEMES = ['light', 'dark', 'auto'] as const;
export type ThemeChoice = (typeof THEMES)[number];
/** Read by assets/theme-boot.js before the application starts. */
export const THEME_KEY = 'sfl.theme';

const DEFAULT: ThemeChoice = 'dark';

function stored(): ThemeChoice {
  try {
    const value = localStorage.getItem(THEME_KEY) as ThemeChoice;
    return THEMES.includes(value) ? value : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

/**
 * The theme of the site (S10.50): dark until the person chooses. The choice lives at the account
 * and in this browser, which serves a guest and the first paint (assets/theme-boot.js).
 */
@Service()
export class ThemeStore {
  private readonly document = inject(DOCUMENT);
  private readonly root = this.document.documentElement;
  private readonly preferences = inject(PreferencesStore);
  private readonly flags = inject(FeatureState).flags;
  private readonly device = matchMedia('(prefers-color-scheme: light)');

  private readonly inBrowser = signal(stored());
  private readonly deviceIsLight = signal(this.device.matches);

  readonly choice = computed(
    (): ThemeChoice => this.preferences.current().theme ?? this.inBrowser(),
  );
  /** What the page wears: `auto` is answered by the device, no switch means dark. */
  readonly shown = computed((): 'light' | 'dark' => {
    if (!this.flags().FF_PUBLIC_SHELL_THEME_SWITCH.enabled) return 'dark';
    const choice = this.choice();
    if (choice !== 'auto') return choice;
    return this.deviceIsLight() ? 'light' : 'dark';
  });

  constructor() {
    this.device.addEventListener('change', () =>
      this.deviceIsLight.set(this.device.matches),
    );
    effect(() => {
      this.root.dataset['theme'] = this.shown();
      // The bar of the phone above the page wears the colour of our header (S10.240)
      const colour = getComputedStyle(this.root).getPropertyValue('--sfl-bg');
      if (colour)
        this.document
          .querySelector('meta[name="theme-color"]')
          ?.setAttribute('content', colour.trim());
    });
    // The choice of the account is left here for the next first paint
    effect(() => {
      const { theme } = this.preferences.current();
      if (theme) this.keepInBrowser(theme);
    });
  }

  choose(theme: ThemeChoice): void {
    this.keepInBrowser(theme);
    if (this.preferences.enabled())
      this.preferences.save({ theme }).subscribe({ error: () => undefined });
  }

  /** The choice of this browser alone: a guest, or the account is written by the caller. */
  keepInBrowser(theme: ThemeChoice): void {
    this.inBrowser.set(theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // a blocked storage only loses the memory of the choice
    }
  }
}
