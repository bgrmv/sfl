import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { pipe, switchMap, tap } from 'rxjs';
import { toResult } from '@shared/api/to-result';
import { tapResult } from '@shared/store/tap-result';
import { GameService } from '../api/game.service';

interface State {
  total: number;
  seasons: { season: number; numbers: number[] }[];
  loaded: boolean;
  /** A request is on the way: the page says so, the old numbers wait. */
  loading: boolean;
}

/**
 * The past Saturdays without a game, of all the seasons: the badge of the menu and the page
 * "Missing games" (provided by the admin layout). A failed load keeps the last answer: a badge is not worth an error.
 */
export const MissingGamesStore = signalStore(
  withState<State>({ total: 0, seasons: [], loaded: false, loading: false }),
  withMethods((store, games = inject(GameService)) => ({
    load: rxMethod<void>(
      pipe(
        tap(() => patchState(store, { loading: true })),
        switchMap(() =>
          games.missing().pipe(
            toResult(),
            tapResult({
              ok: ({ total, seasons }) =>
                patchState(store, {
                  total,
                  seasons,
                  loaded: true,
                  loading: false,
                }),
              err: () => patchState(store, { loading: false }),
            }),
          ),
        ),
      ),
    ),
  })),
);
