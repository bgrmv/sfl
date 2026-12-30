import { friendlyDay, seasonOf } from '@sfl/domain';
import { inject } from '@angular/core';
import {
  patchState,
  signalStore,
  type,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import {
  entityConfig,
  setAllEntities,
  withEntities,
} from '@ngrx/signals/entities';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { toResult } from '@shared/api/to-result';
import { injectNotifier } from '@shared/store/inject-notifier';
import { tapResult } from '@shared/store/tap-result';
import {
  setError,
  setFulfilled,
  setPending,
  withRequestStatus,
} from '@shared/store/with-request-status';
import { pipe, switchMap, tap } from 'rxjs';
import { GameService } from '../api/game.service';
import { IGameDTO } from './game';
import { buildSeasonCards } from './season-cards';

export interface TGamesStore {
  season: number;
}

const GAMES_ENTITY_CONFIG = entityConfig({
  entity: type<IGameDTO>(),
  collection: 'games',
  selectId: game => game.id,
});

export const GamesStore = signalStore(
  withState<TGamesStore>({ season: seasonOf(new Date()) }),
  withRequestStatus(),
  withEntities(GAMES_ENTITY_CONFIG),
  withComputed(({ isPending }) => ({ loading: isPending })),
  withMethods(
    (store, gameService = inject(GameService), notify = injectNotifier()) => ({
      updateSeason(season: number) {
        patchState(store, { season });
      },

      /**
       * The season, Saturday by Saturday; with the number of a friendly game that game alone
       * (S10.228). `switchMap` drops the answer of a previous season.
       */
      initGamesStore: rxMethod<{ season: number; number?: number }>(
        pipe(
          tap(() => patchState(store, setPending())),
          switchMap(({ season, number }) => {
            const friendly = number !== undefined && !!friendlyDay(number);
            return gameService
              .find(
                friendly ? { season, number, kind: 'friendly' } : { season },
              )
              .pipe(
                toResult(),
                tapResult({
                  ok: games =>
                    patchState(
                      store,
                      setAllEntities(
                        friendly ? games : buildSeasonCards(games, season),
                        GAMES_ENTITY_CONFIG,
                      ),
                      setFulfilled(),
                    ),
                  err: error =>
                    patchState(store, setError(notify.error(error))),
                }),
              );
          }),
        ),
      ),
    }),
  ),
);
