import { inject } from '@angular/core';
import type { ProcessQueue } from '@sfl/schemas';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { pipe, switchMap, tap } from 'rxjs';
import { toResult } from '@shared/api/to-result';
import { tapResult } from '@shared/store/tap-result';
import { GameService } from '../api/game.service';

/**
 * How much of the old games is processed (S10.40): the counter of the menu and of the header, and
 * the page Process games (provided by the admin layout). A failed load keeps the last answer.
 */
export const ProcessQueueStore = signalStore(
  withState<{ summary: ProcessQueue | null; failed: boolean }>({
    summary: null,
    failed: false,
  }),
  withMethods((store, games = inject(GameService)) => ({
    load: rxMethod<void>(
      pipe(
        tap(() => patchState(store, { failed: false })),
        switchMap(() =>
          games.queue().pipe(
            toResult(),
            tapResult({
              ok: summary => patchState(store, { summary }),
              err: () => patchState(store, { failed: true }),
            }),
          ),
        ),
      ),
    ),
  })),
);
