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

/** The working season of the admin, kept in this browser (S10.103). */
export const WORKING_SEASON_KEY = 'sfl.workingSeason';

/**
 * The season chosen last time, while the season of today is the one it was chosen in: a new
 * season starts with itself. A broken record is dropped.
 */
function storedSeason(today: number): number {
  try {
    const raw = localStorage.getItem(WORKING_SEASON_KEY);
    if (!raw) return today;
    const { season, chosenIn } = JSON.parse(raw) as {
      season?: unknown;
      chosenIn?: unknown;
    };
    if (
      chosenIn === today &&
      Number.isInteger(season) &&
      (season as number) >= FIRST_SEASON &&
      (season as number) <= today
    )
      return season as number;
    localStorage.removeItem(WORKING_SEASON_KEY);
  } catch {
    // blocked storage or garbage: the season of today
  }
  return today;
}

/**
 * The working season: one for the whole admin, so the menu counters, the lists, the ribbon,
 * the requests and the new games agree. It is kept in this browser until a new season starts
 * (owner 2026-12-19, S10.103).
 */
export const SeasonStore = signalStore(
  { providedIn: 'root' },
  withState(() => ({ season: storedSeason(seasonOf(new Date())) })),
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
      if (!Number.isInteger(season) || season < FIRST_SEASON) return;
      patchState(store, { season });
      try {
        localStorage.setItem(
          WORKING_SEASON_KEY,
          JSON.stringify({ season, chosenIn: seasonOf(new Date()) }),
        );
      } catch {
        // a blocked storage only loses the memory of the choice
      }
    },
  })),
);
