import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import type { PreferencesInput } from '@sfl/schemas';
import { LanguageSwitchComponent } from '@features/language-switch';
import { ThemeSwitchComponent } from '@features/theme-switch';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { LanguageStore } from '@shared/store/language.store';
import { PreferencesStore } from '@shared/store/preferences.store';
import {
  RATING_SYSTEMS,
  RatingSystemStore,
  type RatingSystemName,
} from '@shared/store/rating-system.store';
import { ThemeStore } from '@shared/store/theme.store';
import { KIT } from '@shared/ui/kit';
import { ACCOUNT_TEXTS } from '@shared/i18n/account';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { SHELL_TEXTS } from '@shared/i18n/shell';
import { PROFILE_TEXTS } from '../i18n';

/** The options of a switch: the first is the site's own way, kept as no choice at all. */
const SEASONS = { current: null, last: 'last', career: 'career' } as const;
const VIEWS = { page: null, table: 'table', cards: 'cards' } as const;
const VALUES = { total: null, game: 'game' } as const;

const keyOf = (options: Record<string, string | null>, value?: string) =>
  Object.keys(options).find(key => options[key] === value) ??
  Object.keys(options)[0];

/** How the pages open for me (S10.169). Every switch is saved at once. */
@Component({
  selector: 'sfl-preferences-card',
  imports: [...KIT, LanguageSwitchComponent, ThemeSwitchComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sfl-card
      flag="FF_PUBLIC_PROFILE_PREFERENCES"
      [title]="t().title"
    >
      <p class="k-small k-muted">
        {{ t().lead }}
      </p>
      <div class="k-field">
        <span class="k-label">{{ t().season }}</span>
        <sfl-segmented
          [label]="t().season"
          [options]="seasons"
          [labels]="t().seasons"
          [value]="season()"
          (changed)="pickSeason($event)"
        />
        <span class="k-hint">
          {{ t().seasonHint }}
        </span>
      </div>
      <div class="k-field">
        <span class="k-label">{{ t().view }}</span>
        <sfl-segmented
          [label]="t().view"
          [options]="views"
          [labels]="t().views"
          [value]="view()"
          (changed)="pickView($event)"
        />
      </div>
      <div class="k-field">
        <span class="k-label">{{ t().values }}</span>
        <sfl-segmented
          [label]="t().values"
          [options]="values"
          [labels]="t().valueNames"
          [value]="value()"
          (changed)="pickValues($event)"
        />
      </div>
      <div class="k-field">
        <span class="k-label">{{ t().system }}</span>
        <sfl-segmented
          [label]="t().system"
          [options]="systems"
          [labels]="league().systems"
          [value]="rating.system()"
          (changed)="pickSystem($any($event))"
        />
        <span class="k-hint">
          {{ t().systemHint }}
        </span>
      </div>
      <div
        *sflFeature="'FF_PUBLIC_SHELL_THEME_SWITCH'"
        class="k-field"
      >
        <span class="k-label">{{ shell().theme.name }}</span>
        <sfl-theme-switch />
        <span class="k-hint">{{ t().themeHint }}</span>
      </div>
      <div
        *sflFeature="'FF_PUBLIC_SHELL_LANGUAGE'"
        class="k-field"
      >
        <span class="k-label">{{ shell().language.name }}</span>
        <sfl-language-switch withBrowser />
      </div>
      <div class="k-row">
        <button
          sflBtn
          variant="ghost"
          type="button"
          [disabled]="untouched()"
          (click)="reset()"
        >
          {{ t().reset }}
        </button>
        <span
          class="k-muted k-small"
          role="status"
        >
          {{ saved() ? words().saved : '' }}
        </span>
      </div>
      @if (error()) {
        <p
          class="k-callout"
          role="alert"
        >
          {{ error() }}
        </p>
      }
    </sfl-card>
  `,
})
export class PreferencesCardComponent {
  private readonly store = inject(PreferencesStore);
  protected readonly rating = inject(RatingSystemStore);
  private readonly theme = inject(ThemeStore);
  private readonly language = inject(LanguageStore);

  protected readonly t = computed(() => PROFILE_TEXTS().preferences);
  protected readonly words = ACCOUNT_TEXTS;
  protected readonly shell = SHELL_TEXTS;
  protected readonly league = LEAGUE_TEXTS;

  protected readonly seasons = Object.keys(SEASONS);
  protected readonly views = Object.keys(VIEWS);
  protected readonly values = Object.keys(VALUES);
  protected readonly systems = RATING_SYSTEMS;

  private readonly current = this.store.current;
  protected readonly season = computed(() =>
    keyOf(SEASONS, this.current().season),
  );
  protected readonly view = computed(() => keyOf(VIEWS, this.current().view));
  protected readonly value = computed(() =>
    keyOf(VALUES, this.current().values),
  );
  protected readonly untouched = computed(
    () =>
      !Object.keys(this.current()).length &&
      this.rating.system() === 'Ancient' &&
      this.theme.choice() === 'dark' &&
      !this.language.choice(),
  );

  protected readonly saved = signal(false);
  protected readonly error = signal('');

  protected pickSeason(key: string) {
    this.save({ season: SEASONS[key as keyof typeof SEASONS] });
  }

  protected pickView(key: string) {
    this.save({ view: VIEWS[key as keyof typeof VIEWS] });
  }

  protected pickValues(key: string) {
    this.save({ values: VALUES[key as keyof typeof VALUES] });
  }

  protected pickSystem(system: RatingSystemName) {
    this.rating.keepInBrowser(system);
    this.save({ system });
  }

  protected reset() {
    this.rating.keepInBrowser('Ancient');
    this.theme.keepInBrowser('dark');
    this.language.keepInBrowser(null);
    this.save({
      season: null,
      lastSeason: null,
      view: null,
      values: null,
      system: null,
      theme: null,
      language: null,
    });
  }

  private save(input: PreferencesInput) {
    this.saved.set(false);
    this.error.set('');
    this.store
      .save(input)
      .pipe(toResult())
      .subscribe(result => {
        if (result.ok) this.saved.set(true);
        else this.error.set(apiErrorMessage(result.error));
      });
  }
}
