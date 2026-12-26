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

/** The options of a switch: the first is the site's own way, kept as no choice at all. */
const SEASONS = {
  'Current season': null,
  'Last opened': 'last',
  'All time': 'career',
} as const;
const VIEWS = {
  'As the page has it': null,
  Table: 'table',
  Cards: 'cards',
} as const;
const VALUES = { Total: null, 'Per game': 'game' } as const;

const labelOf = (options: Record<string, string | null>, value?: string) =>
  Object.keys(options).find(label => options[label] === value) ??
  Object.keys(options)[0];

/** How the pages open for me (S10.169). Every switch is saved at once. */
@Component({
  selector: 'sfl-preferences-card',
  imports: [...KIT, LanguageSwitchComponent, ThemeSwitchComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sfl-card
      flag="FF_PROFILE_PREFERENCES"
      title="Preferences"
    >
      <p class="k-small k-muted">
        How the pages open for you, on every device. The switches on the pages
        still work as before.
      </p>
      <div class="k-field">
        <span class="k-label">Season</span>
        <sfl-segmented
          label="Season"
          [options]="seasons"
          [value]="season()"
          (changed)="pickSeason($event)"
        />
        <span class="k-hint">
          Games has no all-time list: there it opens the current season.
        </span>
      </div>
      <div class="k-field">
        <span class="k-label">View of lists</span>
        <sfl-segmented
          label="View of lists"
          [options]="views"
          [value]="view()"
          (changed)="pickView($event)"
        />
      </div>
      <div class="k-field">
        <span class="k-label">Numbers in Statistics</span>
        <sfl-segmented
          label="Numbers in Statistics"
          [options]="values"
          [value]="value()"
          (changed)="pickValues($event)"
        />
      </div>
      <div class="k-field">
        <span class="k-label">Scoring system</span>
        <sfl-segmented
          label="Scoring system"
          [options]="systems"
          [value]="rating.system()"
          (changed)="pickSystem($any($event))"
        />
        <span class="k-hint">
          Seasons before S26/27 have only Ancient. The switch at a table changes
          this too.
        </span>
      </div>
      <div
        *sflFeature="'FF_SHELL_THEME_SWITCH'"
        class="k-field"
      >
        <span class="k-label">Theme</span>
        <sfl-theme-switch />
        <span class="k-hint">Auto: as your device has it.</span>
      </div>
      <div
        *sflFeature="'FF_SHELL_LANGUAGE'"
        class="k-field"
      >
        <span class="k-label">Language</span>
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
          Reset to defaults
        </button>
        <span
          class="k-muted k-small"
          role="status"
        >
          {{ saved() ? 'Saved' : '' }}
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

  protected readonly seasons = Object.keys(SEASONS);
  protected readonly views = Object.keys(VIEWS);
  protected readonly values = Object.keys(VALUES);
  protected readonly systems = RATING_SYSTEMS;

  private readonly current = this.store.current;
  protected readonly season = computed(() =>
    labelOf(SEASONS, this.current().season),
  );
  protected readonly view = computed(() => labelOf(VIEWS, this.current().view));
  protected readonly value = computed(() =>
    labelOf(VALUES, this.current().values),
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

  protected pickSeason(label: string) {
    this.save({ season: SEASONS[label as keyof typeof SEASONS] });
  }

  protected pickView(label: string) {
    this.save({ view: VIEWS[label as keyof typeof VIEWS] });
  }

  protected pickValues(label: string) {
    this.save({ values: VALUES[label as keyof typeof VALUES] });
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
