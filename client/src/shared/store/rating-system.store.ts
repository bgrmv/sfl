import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { hasPositionalSystem } from '@sfl/schemas';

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
 * The chosen rating system, remembered per browser. There is no switch in the header any
 * more (S10.127): a table of a season from S26/27 shows its own `sfl-system-switch`, an older
 * season is always ANCIENT (`systemOfSeason`).
 */
export const RatingSystemStore = signalStore(
  { providedIn: 'root' },
  withState(() => ({ system: stored() })),
  withMethods(store => ({
    choose(system: RatingSystemName) {
      patchState(store, { system });
      try {
        localStorage.setItem(RATING_SYSTEM_KEY, system);
      } catch {
        // a blocked storage only loses the memory of the choice
      }
    },
  })),
);
