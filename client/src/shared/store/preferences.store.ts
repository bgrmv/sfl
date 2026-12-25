import { computed, inject, linkedSignal, Service } from '@angular/core';
import type { Preferences, PreferencesInput } from '@sfl/schemas';
import { catchError, map, Observable, tap, throwError } from 'rxjs';
import { HttpService } from '@shared/api/http.service';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureState } from '@shared/config/feature-state';

const NONE: Preferences = {};

/**
 * The season a page opens with: `keys` are the ones it offers, its own default first, `all` for
 * the career. A choice the page does not have gives its default.
 */
export function openingSeason(
  { season, lastSeason }: Preferences,
  keys: readonly string[],
): string {
  const wanted =
    season === 'career' ? 'all' : season === 'last' ? String(lastSeason) : '';
  return keys.includes(wanted) ? wanted : keys[0];
}

/** `input` over `saved`; `null` takes a choice away. */
function changed(saved: Preferences, input: PreferencesInput): Preferences {
  return Object.fromEntries(
    Object.entries({ ...saved, ...input }).filter(([, value]) => value != null),
  );
}

/**
 * How the pages open for the signed-in person (S10.169). They come with the session, before the
 * first page, so nothing blinks. A guest has none: the site decides.
 */
@Service()
export class PreferencesStore {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpService);
  private readonly flags = inject(FeatureState).flags;

  readonly enabled = computed(
    () => this.flags().FF_PROFILE_PREFERENCES.enabled && !!this.auth.user(),
  );
  private readonly saved = linkedSignal(
    () => this.auth.user()?.preferences ?? NONE,
  );
  readonly current = computed(() => (this.enabled() ? this.saved() : NONE));

  /** Applied at once and taken back if the server refuses. */
  save(input: PreferencesInput): Observable<void> {
    const before = this.saved();
    this.saved.set(changed(before, input));
    return this.http
      .patch<PreferencesInput, Preferences>('me/preferences', input)
      .pipe(
        tap(answer => this.saved.set(answer)),
        catchError(error => {
          this.saved.set(before);
          return throwError(() => error);
        }),
        map(() => undefined),
      );
  }

  /** The season the person opened: kept only for who asked to open with the last one. */
  opened(key: string | number): void {
    const lastSeason = Number(key);
    const { season, lastSeason: kept } = this.current();
    if (season !== 'last' || !Number.isInteger(lastSeason)) return;
    if (lastSeason === kept) return;
    // A failure only loses the memory of the season
    this.save({ lastSeason }).subscribe({ error: () => undefined });
  }

  /** `Table` or `Cards` as the switches of the pages name them; `own` is the page's default. */
  view(own: 'Table' | 'Cards'): 'Table' | 'Cards' {
    const { view } = this.current();
    return view ? (view === 'cards' ? 'Cards' : 'Table') : own;
  }
}
