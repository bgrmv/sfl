import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { hasPositionalSystem } from '@sfl/schemas';
import { PreferencesStore } from './preferences.store';

export const RATING_SYSTEMS = ['Ancient', 'Positional'] as const;
export type RatingSystemName = (typeof RATING_SYSTEMS)[number];
export const RATING_SYSTEM_KEY = 'sfl.ratingSystem';

function stored(): RatingSystemName {
  try {
    const value = localStorage.getItem(RATING_SYSTEM_KEY);
    return RATING_SYSTEMS.includes(value as RatingSystemName)
      ? (value as RatingSystemName)
      : 'Ancient';
  } catch {
    return 'Ancient';
  }
}

/**
 * Whether a season (a year, or `all` for the career) has two systems: from S26/27 only
 * (S10.127). The career sums the seasons that have them.
 */
export function seasonHasSystems(season: string | number): boolean {
  if (season === 'all') return true;
  const year = Number(season);
  return Number.isFinite(year) && hasPositionalSystem(year);
}

/** The system a season is shown in: the choice, or ANCIENT before S26/27 (S10.127). */
export function systemOfSeason(
  chosen: RatingSystemName,
  season: string | number,
): RatingSystemName {
  return seasonHasSystems(season) ? chosen : 'Ancient';
}

/**
 * The chosen rating system, remembered at the account (S10.169) and in this browser, which
 * serves a guest. There is no switch in the header any more (S10.127): a table of a season from
 * S26/27 shows its own `sfl-system-switch`, an older season is always ANCIENT (`systemOfSeason`).
 */
export const RatingSystemStore = signalStore(
  { providedIn: 'root' },
  withState(() => ({ inBrowser: stored() })),
  withProps(() => ({ _preferences: inject(PreferencesStore) })),
  withComputed(({ inBrowser, _preferences }) => ({
    system: computed(
      (): RatingSystemName => _preferences.current().system ?? inBrowser(),
    ),
  })),
  withMethods(store => ({
    /** The choice of this browser alone: a guest, or the account is written by the caller. */
    keepInBrowser(system: RatingSystemName) {
      patchState(store, { inBrowser: system });
      try {
        localStorage.setItem(RATING_SYSTEM_KEY, system);
      } catch {
        // a blocked storage only loses the memory of the choice
      }
    },
  })),
  withMethods(store => ({
    choose(system: RatingSystemName) {
      store.keepInBrowser(system);
      if (store._preferences.enabled())
        store._preferences
          .save({ system })
          .subscribe({ error: () => undefined });
    },
  })),
);
