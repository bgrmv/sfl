import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { LANGUAGE_NAMES, LANGUAGES } from '@shared/i18n';
import { SHELL_TEXTS } from '@shared/i18n/shell';
import { LanguageStore } from '@shared/store/language.store';
// Straight from the files, not the index of the kit: see app.component.ts (S12.3)
import { SegmentedComponent } from '@shared/ui/kit/primitives';

const LANGS = Object.fromEntries(LANGUAGES.map(l => [LANGUAGE_NAMES[l], l]));

/** English, Latviešu, Русский: the page changes at once, the choice is kept (S10.203). */
@Component({
  selector: 'sfl-language-switch',
  imports: [SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    /* A list: three names in a row do not fit beside the edge of a phone */
    :host(.column) sfl-segmented {
      display: flex;
      flex-direction: column;
    }
  `,
  template: `
    <sfl-segmented
      [label]="t().name"
      [options]="options()"
      [langs]="langs"
      [value]="value()"
      (changed)="choose($event)"
    />
  `,
})
export class LanguageSwitchComponent {
  /** With the choice "as in the browser": for the settings, the header shows what is on. */
  readonly withBrowser = input(false, { transform: booleanAttribute });

  private readonly store = inject(LanguageStore);
  protected readonly langs = LANGS;
  protected readonly t = computed(() => SHELL_TEXTS().language);
  protected readonly options = computed(() => [
    ...(this.withBrowser() ? [this.t().browser] : []),
    ...Object.keys(LANGS),
  ]);
  protected readonly value = computed(() => {
    const choice = this.store.choice();
    if (this.withBrowser() && !choice) return this.t().browser;
    return LANGUAGE_NAMES[this.store.wanted()];
  });

  protected choose(name: string) {
    this.store.choose(LANGS[name] ?? null);
  }
}
