import { computed } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import { seasonLabel, seasonOf } from '@sfl/domain';

/** The first season the league has games of. */
const FIRST_SEASON = 2011;

/**
 * The season the person looks at: one for the whole admin, so the menu counters, the lists,
 * the ribbon and the requests agree. A new visit starts at the season of today.
 */
export const SeasonStore = signalStore(
  { providedIn: 'root' },
  withState(() => ({ season: seasonOf(new Date()) })),
  withComputed(({ season }) => ({
    /** The season of today: the choice list starts with it. */
    latest: computed(() => seasonOf(new Date())),
    label: computed(() => seasonLabel(season())),
  })),
  withComputed(({ latest }) => ({
    choices: computed(() =>
      Array.from(
        { length: latest() - FIRST_SEASON + 1 },
        (_, i) => latest() - i,
      ),
    ),
  })),
  withMethods(store => ({
    select(season: number) {
      if (Number.isInteger(season) && season >= FIRST_SEASON)
        patchState(store, { season });
    },
  })),
);
