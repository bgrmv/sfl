import { computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { PlayersService } from '@entities/player';
import { TeamsService } from '@entities/team';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { injectNotifier } from '@shared/store/inject-notifier';
import { tapResult } from '@shared/store/tap-result';
import { toResult } from '@shared/api/to-result';
import { cloneDeep, omit, pickBy } from 'lodash-es';
import {
  EMPTY,
  Observable,
  catchError,
  finalize,
  first,
  forkJoin,
  last,
  map,
  exhaustMap,
  of,
  pipe,
  switchMap,
  tap,
} from 'rxjs';
import { friendlyDay, gameAuthor } from '@sfl/domain';
import { invitedAsPlayers } from './invited';
import { gameEventViolations, type GameEvent } from '@sfl/schemas';
import { EnumGameMode } from './game-mode';
import { EnumGameStatus, GamesStore, SeasonStore } from '@entities/game';
import { GameService } from '@entities/game';
import { IGameDTO, TGameFinal, TPlayerStatisticFinal } from '@entities/game';
import { validateGameRules } from './game-rules';
import { INITIAL_NEW_GAME_STATE } from './new-game.state';
import {
  changedAdditions,
  isNewGameChanged,
  sameOrder,
  withoutAdditions,
} from './new-game.compare';
import {
  initGameCreation,
  initGameEdition,
  matchStatisticsPlayerData,
  normalizeSavedGame,
} from './new-game.init';
import { validateTeamsAndStatistics } from './new-game.validation';
import { withPlayersFeature } from './players.feature';
import { withPlayerStatisticsFeature } from './statistics.feature';
import { withTeamsFeature } from './teams.feature';

/** What follows the creation of a game (S10.125, S10.126). */
export interface SaveGameRequest {
  /** Where to go then; else the wizard of the new game. */
  next?: readonly unknown[];
  /** The query of that address, `{ step: 3 }`. */
  query?: Record<string, string | number>;
  /** Runs before the leave, with the created game. */
  onCreated?: (game: IGameDTO) => Observable<unknown>;
}

// Read https://offering.solutions/blog/articles/2023/12/03/ngrx-signal-store-getting-started/

export const NewGameStore = signalStore(
  withState(INITIAL_NEW_GAME_STATE),
  withTeamsFeature(),
  withPlayersFeature(),
  withPlayerStatisticsFeature(),
  withComputed(({ game, loading, initLoading, mode }) => ({
    gameId: computed(() => game().id),
    storeLoaded: computed(
      () =>
        !loading() &&
        !initLoading() &&
        [EnumGameMode.Create, EnumGameMode.Edit].includes(mode()),
    ),
  })),
  // What the form lacks: derived from the data, never stored
  withComputed(({ storeLoaded, game, teamsEntities, statisticsEntities }) => ({
    errors: computed(() =>
      storeLoaded() &&
      // A saved game that is only a note yet (S10.40): nothing is wrong with its empty squads
      !(
        game().id &&
        game().status === EnumGameStatus.New &&
        !statisticsEntities().length
      )
        ? new Map([
            ...validateTeamsAndStatistics({
              teams: teamsEntities(),
              statistics: statisticsEntities(),
            }),
            // The rules of the server (@sfl/schemas): one captain per team,
            // a position for every player of a published game
            ...validateGameRules({
              status: game().status,
              kind: game().kind,
              season: game().season,
              halfTimeAfter: game().halfTimeAfter,
              events: game().events,
              teams: teamsEntities(),
              statistics: statisticsEntities(),
            }),
          ])
        : new Map<string, string>(),
    ),
    /** The order of the goals when the server would take it (S10.27: all or none), else null. */
    sendableEvents: computed(() => {
      const { events } = game();
      if (!events?.length) return null;
      const broken = gameEventViolations({
        teams: teamsEntities(),
        statistics: statisticsEntities(),
        events,
      });
      return broken.length ? null : events;
    }),
  })),
  withComputed(
    ({
      initialValue,
      initLoading,
      errors,
      game,
      teamsEntities,
      statisticsEntities,
      sendableEvents,
    }) => {
      /** The game differs from what the server sent last, errors or not (S10.144). */
      const hasChanges = computed(() => {
        const initial = initialValue();
        if (!initial || initLoading()) return false;
        return isNewGameChanged({
          initialGame: initial,
          actualGame: game(),
          actualTeams: teamsEntities(),
          actualStatistics: statisticsEntities(),
          sendableEvents: sendableEvents(),
        });
      });
      return {
        hasChanges,
        /** The changes the confirmations are for: more than the additions (S10.226). */
        hasConfirmedChanges: computed(() => {
          const initial = initialValue();
          if (!initial || !hasChanges()) return false;
          return isNewGameChanged({
            initialGame: initial,
            actualGame: withoutAdditions(initial, game()),
            actualTeams: teamsEntities(),
            actualStatistics: statisticsEntities(),
            sendableEvents: sendableEvents(),
          });
        }),
        /** The additions not saved yet: what a published game sends (S10.226). */
        additions: computed(() => {
          const initial = initialValue();
          return initial && !initLoading()
            ? changedAdditions(initial, game())
            : {};
        }),
        /** The order was changed and is not complete: it stays in the page, not saved (S10.213). */
        orderWaits: computed(() => {
          const { events } = game();
          return (
            !!events?.length &&
            !sendableEvents() &&
            !sameOrder(initialValue()?.events, events)
          );
        }),
        /** Changes the server would take: none while the form has errors. */
        isFormChanged: computed(() => !errors().size && hasChanges()),
      };
    },
  ),

  withMethods(
    (
      store,
      {
        router,
        activatedRoute,
        gameService,
        playersService,
        teamsService,
        games,
        currentSeason,
      } = {
        router: inject(Router),
        activatedRoute: inject(ActivatedRoute),
        gameService: inject(GameService),
        playersService: inject(PlayersService),
        teamsService: inject(TeamsService),
        games: inject(GamesStore, { optional: true }),
        currentSeason: inject(SeasonStore).season,
      },
    ) => {
      const notify = injectNotifier();

      /**
       * The answer of the server to `sent` becomes the state. What was changed since the game was
       * read for the request (`before`) stays and is still unsaved (S10.213).
       */
      const takeAnswer = (
        sent: IGameDTO,
        answer: IGameDTO,
        before: TGameFinal,
      ) => {
        const saved = normalizeSavedGame(answer);
        const now = store.game();
        // An order still being placed was not sent: it stays here
        const local = sent.events ? undefined : now.events;
        const typed = pickBy(
          now,
          (value, key) => value !== before[key as keyof TGameFinal],
        );
        patchState(store, {
          game: {
            ...saved,
            ...(local?.length ? { events: local } : null),
            ...typed,
          },
          initialValue: cloneDeep(saved),
        });
      };
      const buildGameDTO = (): IGameDTO => {
        const {
          id,
          kind,
          status,
          number,
          season,
          playedAt,
          kornatovskyLink,
          kornatovskyNote,
          description,
          storyAuthorId,
          staffNote,
          look,
          skipReason,
          halfTimeAfter,
          finalScore,
          fanIds,
          invited,
        } = store.game() as IGameDTO;
        const events = store.sendableEvents();
        // The accounts of the players of the squads: a fan put into a squad is no longer one
        const playingPlayers = new Set(
          store.getStatististicsDTOs().map(row => row.playerId),
        );
        const playing = new Set(
          store
            .playersEntities()
            .filter(p => playingPlayers.has(p.id))
            .map(p => p.user?.id)
            .filter(Boolean),
        );
        // Only who stands in a squad is invited to the game (S10.229)
        const guests = (invited ?? []).filter(i => playingPlayers.has(i.id));
        guests.forEach(i => playing.add(i.userId));

        return {
          id,
          // Of a friendly game only (S10.227): a game without a kind is of the league
          ...(kind === 'friendly'
            ? {
                kind,
                invited: guests.map(i => ({ id: i.id, userId: i.userId })),
              }
            : null),
          status,
          number,
          season,
          playedAt,
          kornatovskyLink,
          kornatovskyNote,
          description,
          // The account that wrote the story (S10.132); the server makes its name
          storyAuthorId: storyAuthorId ?? null,
          staffNote: staffNote ?? '',
          look: look ?? 'plain',
          // Of a skipped week (S10.32): written on the page Schedule, kept by a save here
          skipReason: skipReason ?? '',
          // The fans (S10.141): the accounts of the people
          fanIds: (fanIds ?? []).filter(id => !playing.has(id)),
          // All or none (S10.27): an order still being placed stays in the wizard
          ...(events ? { events } : null),
          // The half-time divider (S10.104): goals of the order before the break
          halfTimeAfter: halfTimeAfter ?? null,
          // The final score written down for the check of the table (S10.85)
          finalScore: finalScore ?? null,
          teams: store.teamsEntities(),
          // The starting position is derived by the server from the halves (ADR 0031)
          statistics: store
            .getStatististicsDTOs()
            .map(row => omit(row, 'position', 'positionDetail')),
        } as IGameDTO;
      };

      const additionsRequest = (): Observable<IGameDTO> => {
        const { id, version } = store.game() as IGameDTO;
        return gameService.updateAdditions(id!, store.additions(), version);
      };

      return {
        // Game
        updateStatus: (status: EnumGameStatus): void => {
          patchState(store, state => ({
            game: { ...state.game, status },
          }));
        },
        /**
         * The order of the goals (S10.27): the totals of the players are taken from
         * it, so the two cannot disagree. `null` drops the order, the totals stay.
         */
        /** The order places the totals (S10.27): it never changes them. */
        setEvents(events: GameEvent[] | null): void {
          patchState(store, state => ({
            game: { ...state.game, events: events ?? undefined },
          }));
        },
        /** Back to what the server sent last: the changes not saved yet are dropped (S10.158). */
        discardChanges(): void {
          const initial = store.initialValue();
          if (!initial) return;
          const game = cloneDeep(initial);
          patchState(store, { game });
          store.initTeamsEntity(game.teams);
          store.initEntityStatistics(
            matchStatisticsPlayerData({
              players: [
                ...store.playersEntities(),
                ...invitedAsPlayers(game.invited),
              ],
              statistics: game.statistics as TPlayerStatisticFinal[],
            }),
          );
        },
        updateGameFields(game: Partial<TGameFinal>): void {
          patchState(store, state => ({
            game: { ...state.game, ...game },
          }));
        },
        /**
         * Create, then run `onCreated` (S10.125: the to-do items kept in the page), then leave
         * for the given address, else for the wizard of the new game. The page of the new game
         * is another one, so what the old page still holds goes before the leave.
         * `exhaustMap` ignores a second click while a request runs.
         */
        saveGame: rxMethod<SaveGameRequest | readonly unknown[] | void>(
          pipe(
            exhaustMap(input => {
              const req: SaveGameRequest = Array.isArray(input)
                ? { next: input }
                : ((input as SaveGameRequest | undefined) ?? {});
              patchState(store, { saving: true });
              return gameService.create(buildGameDTO()).pipe(
                switchMap(created =>
                  (req.onCreated?.(created) ?? of(null)).pipe(
                    last(null, null),
                    // The game is made: a failed after-step is told, the leave still happens
                    catchError(e => {
                      notify.error(e as never);
                      return of(null);
                    }),
                    map(() => created),
                  ),
                ),
                toResult(),
                tapResult({
                  ok: ({ season, number }) => {
                    patchState(store, { saveFailed: false });
                    notify.success('Game created');
                    games?.initGamesStore({ season: currentSeason() });
                    const to = req.next
                      ? [...req.next]
                      : ['admin', 'wizard', season, number];
                    if (req.query) {
                      router.navigate(to, { queryParams: req.query });
                    } else {
                      router.navigate(to);
                    }
                  },
                  err: error => {
                    patchState(store, { saveFailed: true });
                    notify.error(error);
                  },
                }),
                finalize(() => patchState(store, { saving: false })),
              );
            }),
          ),
        ),

        /** The update of the page that leaves (S10.142): a plain request, the state is not kept. */
        saveRequest(): Observable<IGameDTO> {
          const dto = buildGameDTO();
          return gameService.update(
            dto.id!,
            dto,
            (store.game() as IGameDTO).version,
          );
        },

        /** The additions of the page that leaves, a plain request like `saveRequest`. */
        additionsRequest,

        /** The additions of a published game: its votes and statistics stay (S10.226). */
        saveAdditions: rxMethod<void>(
          pipe(
            exhaustMap(() => {
              patchState(store, { saving: true });
              const before = store.game();
              return additionsRequest().pipe(
                toResult(),
                tapResult({
                  ok: saved => {
                    patchState(store, { saveFailed: false });
                    takeAnswer(before as IGameDTO, saved, before);
                    notify.success('Saved: the game stays published');
                    games?.initGamesStore({ season: currentSeason() });
                  },
                  err: error => {
                    patchState(store, { saveFailed: true });
                    notify.error(error);
                  },
                }),
                finalize(() => patchState(store, { saving: false })),
              );
            }),
          ),
        ),

        /** Update: the answer of the server becomes the state, no reload. */
        updateGame: rxMethod<void>(
          pipe(
            exhaustMap(() => {
              patchState(store, { saving: true });
              const before = store.game();
              const dto = buildGameDTO();
              return gameService
                .update(dto.id!, dto, (store.game() as IGameDTO).version)
                .pipe(
                  toResult(),
                  tapResult({
                    ok: saved => {
                      patchState(store, { saveFailed: false });
                      takeAnswer(dto, saved, before);
                      notify.success('Game saved');
                      games?.initGamesStore({ season: currentSeason() });
                    },
                    err: error => {
                      patchState(store, { saveFailed: true });
                      notify.error(error);
                    },
                  }),
                  finalize(() => patchState(store, { saving: false })),
                );
            }),
          ),
        ),

        /**
         * The vote of the signed-in person (S10.142): the changes not saved yet go first, then the
         * confirmation; its answer becomes the state. The creator's vote sends the game to review,
         * the vote of another person publishes it.
         */
        confirmGame: rxMethod<void>(
          pipe(
            exhaustMap(() => {
              patchState(store, { saving: true });
              let before = store.game();
              const dto = buildGameDTO();
              const { version } = store.game() as IGameDTO;
              const seen$: Observable<number | undefined> =
                store.isFormChanged()
                  ? gameService.update(dto.id!, dto, version).pipe(
                      map(saved => {
                        // Kept also when the vote is refused: the next save needs this version
                        takeAnswer(dto, saved, before);
                        before = store.game();
                        return saved.version;
                      }),
                    )
                  : of(version);
              return seen$.pipe(
                switchMap(seen => gameService.confirm(dto.id!, seen)),
                toResult(),
                tapResult({
                  ok: confirmed => {
                    takeAnswer(dto, confirmed, before);
                    notify.success(
                      confirmed.status === EnumGameStatus.Published
                        ? 'Game published'
                        : (confirmed.confirmations ?? []).some(
                              c => c.accountId === gameAuthor(confirmed),
                            )
                          ? 'Confirmed: the game is on review'
                          : 'Sent back to the author',
                    );
                    games?.initGamesStore({ season: currentSeason() });
                  },
                  err: notify.error,
                }),
                finalize(() => patchState(store, { saving: false })),
              );
            }),
          ),
        ),

        /** Loads the game; an error ends one load, the next call works again. */
        initGame: rxMethod<void>(
          pipe(
            tap(() => patchState(store, { loading: true, initLoading: true })),
            switchMap(() =>
              forkJoin({
                paramMap: activatedRoute.paramMap.pipe(first()),
                queryParamMap: activatedRoute.queryParamMap.pipe(first()),
                teams: teamsService.find(),
                players: playersService.find(),
              }).pipe(
                switchMap(({ paramMap, queryParamMap, teams, players }) => {
                  const season = paramMap.get('season');
                  const number = paramMap.get('number');
                  const mode =
                    season && number ? EnumGameMode.Edit : EnumGameMode.Create;

                  const game$: Observable<TGameFinal> =
                    season && number
                      ? gameService
                          .find({
                            season: Number(season),
                            number: Number(number),
                            ...(friendlyDay(Number(number))
                              ? { kind: 'friendly' as const }
                              : null),
                          })
                          .pipe(
                            map(games => {
                              if (!games[0]) {
                                throw new Error('Game not found');
                              }
                              return initGameEdition(games[0]);
                            }),
                          )
                      : of(initGameCreation(queryParamMap, { teams }));

                  return game$.pipe(
                    tap(game => {
                      patchState(store, {
                        mode,
                        game,
                        initialValue: cloneDeep(game),
                        loading: false,
                        initLoading: true,
                      });

                      const rows = game.statistics as TPlayerStatisticFinal[];
                      const stats = matchStatisticsPlayerData({
                        players: [
                          ...players,
                          ...invitedAsPlayers(game.invited),
                        ],
                        statistics: rows,
                      });
                      if (stats.length < rows.length) {
                        notify.fail(
                          'Some players of this game are missing and were left out',
                        );
                      }
                      store.initTeamsEntity(game.teams ?? teams);
                      store.initEntityPlayers(players);
                      store.initEntityStatistics(stats);
                    }),
                    finalize(() => {
                      patchState(store, { loading: false, initLoading: false });
                    }),
                  );
                }),
                // Inside the inner stream: the outer one stays subscribed
                catchError(error => {
                  patchState(store, {
                    loading: false,
                    initLoading: false,
                    mode: EnumGameMode.Unknown,
                  });
                  notify.fail(
                    error instanceof Error
                      ? error.message
                      : 'The game was not loaded',
                  );
                  return EMPTY;
                }),
              ),
            ),
          ),
        ),
      };
    },
  ),
  withHooks({
    onInit({ initGame }) {
      initGame();
    },
  }),
);
