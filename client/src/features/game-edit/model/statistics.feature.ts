import type { MvpPlace } from '@sfl/schemas';
import { computed } from '@angular/core';
import {
  patchState,
  signalStoreFeature,
  type,
  withComputed,
  withMethods,
} from '@ngrx/signals';
import {
  addEntity,
  entityConfig,
  removeEntity,
  setAllEntities,
  updateEntities,
  updateEntity,
  withEntities,
} from '@ngrx/signals/entities';
import { omit } from 'lodash-es';
import { GamePlayerStatistic } from '@entities/game';
import { EnumPlayerPosition } from '@entities/player';
import {
  startingPosition,
  type EnumPlayerPositionDetail,
  type InjuredInHalf,
  type RowHalves,
} from '@sfl/schemas';
import { reorderTeamRows } from '@sfl/domain';
import { bothHalves } from './halves-edit';
import {
  IPlayerStatisticDTO,
  IPlayerStatisticSettings,
  TPlayerStatisticFinal,
  TPlayerStatisticFinalBoolean,
  TPlayerStatisticFinalBooleanKeys,
  TPlayerStatisticFinalIds,
  TPlayerStatisticFinalNumber,
  TPlayerStatisticFinalNumberKeys,
} from '@entities/game';
import { TTeamFinal } from '@entities/team';
import { NewGameState } from './new-game.state';
import { NEW_GAME_TEAMS_ENTITY_CONFIG } from './teams.feature';

const STATISTIC_ENTITY_CONFIG = entityConfig({
  entity: type<TPlayerStatisticFinal>(),
  collection: 'statistics',
  selectId: statistic => statistic.id,
});

export const DEFAULT_STATISTIC_IDS_VALUES: Partial<TPlayerStatisticFinalIds> = {
  playerId: undefined,
  teamId: undefined,
};

export const DEFAULT_STATISTIC_BOOLEAN_VALUES: TPlayerStatisticFinalBoolean = {
  isMVP: false,
  isCaptain: false,
  isDual: false,
};

export const DEFAULT_STATISTIC_NUMBER_VALUES: TPlayerStatisticFinalNumber = {
  goalsByOwn: 0,
  goalsByFoot: 0,
  goalsByHead: 0,
  assists: 0,
  goalsByPenalty: 0,
};

export const DEFAULT_STATISTIC_VALUES: Required<
  Pick<
    TPlayerStatisticFinal,
    TPlayerStatisticFinalNumberKeys | TPlayerStatisticFinalBooleanKeys
  > & {
    position: EnumPlayerPosition | null;
    positionDetail: EnumPlayerPositionDetail | null;
    halves: RowHalves;
    injuredInHalf: InjuredInHalf | null;
  }
> = {
  position: null,
  positionDetail: null,
  halves: bothHalves(null, null),
  injuredInHalf: null,
  ...DEFAULT_STATISTIC_IDS_VALUES,
  ...DEFAULT_STATISTIC_BOOLEAN_VALUES,
  ...DEFAULT_STATISTIC_NUMBER_VALUES,
};

function getOppositeTeamId(
  teamId: string,
  teams: [TTeamFinal, TTeamFinal],
): string {
  return teamId === teams.at(0)?.id ? teams.at(1)!.id : teams.at(0)!.id;
}

export function generatePlayerStatisticID({
  teamId,
  playerId,
}: Pick<IPlayerStatisticDTO, 'teamId' | 'playerId'>): string {
  return `${teamId}~${playerId}`;
}

function mapStatisticDTOtoFinal(
  statistic: TPlayerStatisticFinal,
): TPlayerStatisticFinal {
  return {
    ...statistic,
    id: generatePlayerStatisticID(statistic),
  };
}

function mapStatisticsFinaltoDTO(
  statistics: TPlayerStatisticFinal[],
): IPlayerStatisticDTO[] {
  return statistics.map(stat =>
    omit<TPlayerStatisticFinal, keyof IPlayerStatisticSettings>(
      stat,
      'id',
      'playerData',
    ),
  );
}

export function withPlayerStatisticsFeature() {
  return signalStoreFeature(
    {
      state: type<NewGameState>(),
    },
    withEntities(STATISTIC_ENTITY_CONFIG),
    withEntities(NEW_GAME_TEAMS_ENTITY_CONFIG),
    withComputed(store => ({
      // TODO: need id
      statisticsWithoutTeamId: computed(() =>
        store.statisticsEntities().filter(stat => !stat.teamId),
      ),
      statisticsFirst: computed(() => {
        return store
          .statisticsEntities()
          .filter(stat => stat.teamId === store.teamsEntities().at(0)?.id);
      }),
      // TODO: need id
      statisticsSecond: computed(() => {
        return store
          .statisticsEntities()
          .filter(stat => stat.teamId === store.teamsEntities().at(1)?.id);
      }),
    })),
    withComputed(store => ({
      swapEnabled: computed(
        () =>
          // One side is enough: a lone captain changes colour too (S10.103)
          store.statisticsFirst().length > 0 ||
          store.statisticsSecond().length > 0,
      ),
    })),
    withMethods(store => ({
      /** One position for the whole game: a season before S26/27 has no halves. */
      changePosition(
        { id }: TPlayerStatisticFinal,
        position: EnumPlayerPosition,
        positionDetail: EnumPlayerPositionDetail | null = null,
      ): void {
        patchState(
          store,
          updateEntity(
            {
              id,
              changes: {
                position,
                positionDetail,
                halves: [...bothHalves(position, positionDetail)],
              },
            },
            STATISTIC_ENTITY_CONFIG,
          ),
        );
      },
      /**
       * The halves of a row (S10.107) and, when given, its injury (S10.104). The starting
       * position follows: the server derives it the same way (ADR 0031).
       */
      changeHalves(
        { id }: TPlayerStatisticFinal,
        halves: RowHalves,
        injuredInHalf?: InjuredInHalf | null,
      ): void {
        patchState(
          store,
          updateEntity(
            {
              id,
              changes: {
                halves: [...halves],
                ...startingPosition(halves),
                ...(injuredInHalf === undefined ? {} : { injuredInHalf }),
              },
            },
            STATISTIC_ENTITY_CONFIG,
          ),
        );
      },
      toggleIsMVP({ id }: TPlayerStatisticFinal): void {
        patchState(
          store,
          updateEntity(
            {
              id,
              changes: ({ isMVP }) => ({ isMVP: !isMVP }),
            },
            STATISTIC_ENTITY_CONFIG,
          ),
        );
      },
      /**
       * Gives the medal of MVP to the player, or takes it back with null (S10.101): one player
       * for each medal, so it leaves whoever had it; a medal makes the player MVP. Both rows
       * of a dual player change together.
       */
      setMvpPlace(
        { playerId }: TPlayerStatisticFinal,
        place: MvpPlace | null,
      ): void {
        patchState(
          store,
          updateEntities(
            {
              predicate: s => s.playerId === playerId,
              changes: { mvpPlace: place, isMVP: place !== null },
            },
            STATISTIC_ENTITY_CONFIG,
          ),
        );
        if (place === null) return;
        patchState(
          store,
          updateEntities(
            {
              predicate: s => s.playerId !== playerId && s.mvpPlace === place,
              changes: { mvpPlace: null, isMVP: false },
            },
            STATISTIC_ENTITY_CONFIG,
          ),
        );
      },
      toggleIsCaptain({ id, teamId }: GamePlayerStatistic): void {
        patchState(
          store,
          updateEntities(
            {
              predicate: statistic => statistic.teamId === teamId,
              changes: {
                isCaptain: false,
              },
            },
            STATISTIC_ENTITY_CONFIG,
          ),
          updateEntity(
            { id, changes: { isCaptain: true } },
            STATISTIC_ENTITY_CONFIG,
          ),
        );
      },

      // Here we get actual dual state at once
      toggleDual(statistic: GamePlayerStatistic): void {
        const { id, teamId, playerId, isDual } = statistic;

        if (!isDual) {
          const statisticsWithThisPlayerIdLength = store
            .statisticsEntities()
            .filter(stat => stat.playerId === playerId).length;

          // Dual false mean:
          switch (statisticsWithThisPlayerIdLength) {
            // If in statistics array only one player - set dual false
            case 1:
              return patchState(
                store,
                updateEntity(
                  {
                    id: statistic.id,
                    changes: { isDual: false },
                  },
                  STATISTIC_ENTITY_CONFIG,
                ),
              );
            case 2:
              // If in statistics array only one player - remove current and set second dual false

              return patchState(
                store,
                removeEntity(id, STATISTIC_ENTITY_CONFIG),
                updateEntities(
                  {
                    predicate: statistic => statistic.playerId === playerId,
                    changes: { isDual: false },
                  },
                  STATISTIC_ENTITY_CONFIG,
                ),
              );
            default:
              throw new Error(
                'Not implemented for statistics more than 2 players',
              );
          }
        }

        // Update current and add new one
        const teams = store.teamsEntities() as [TTeamFinal, TTeamFinal];
        const oppositeTeamId = getOppositeTeamId(teamId, teams);
        const oppositeId = generatePlayerStatisticID({
          teamId: oppositeTeamId,
          playerId,
        });

        patchState(
          store,
          updateEntity(
            {
              id,
              changes: { isDual: true },
            },
            STATISTIC_ENTITY_CONFIG,
          ),
          addEntity(
            {
              ...statistic,
              id: oppositeId,
              teamId: oppositeTeamId,
              isCaptain: false,
              isDual: true,
            },
            STATISTIC_ENTITY_CONFIG,
          ),
        );
      },

      patchNumberKeysStatistics({
        statistic,
        number,
        key,
      }: {
        statistic: GamePlayerStatistic;
        number: number;
        key: TPlayerStatisticFinalNumberKeys;
      }): void {
        patchState(
          store,
          updateEntity(
            {
              id: statistic.id,
              changes: {
                [key]: statistic[key] + number,
              },
            },
            STATISTIC_ENTITY_CONFIG,
          ),
        );
      },
      addStatisticPlayer(statistic: TPlayerStatisticFinal): void {
        patchState(
          store,
          addEntity(
            {
              ...statistic,
              id: generatePlayerStatisticID(statistic),
              isDual: false,
            },
            STATISTIC_ENTITY_CONFIG,
          ),
        );
      },
      removeStatisticPlayer(id: string) {
        patchState(store, removeEntity(id, STATISTIC_ENTITY_CONFIG));
      },
      /** A pick moves within its team (S10.139): indexes of the draft order, the captain is 0. */
      moveStatisticRow(teamId: string, from: number, to: number): void {
        patchState(
          store,
          setAllEntities(
            reorderTeamRows(store.statisticsEntities(), teamId, from, to),
            STATISTIC_ENTITY_CONFIG,
          ),
        );
      },
      getStatististicsDTOs(): IPlayerStatisticDTO[] {
        return mapStatisticsFinaltoDTO(store.statisticsEntities());
      },
      initEntityStatistics(statistics: TPlayerStatisticFinal[]): void {
        patchState(
          store,
          setAllEntities(
            statistics.map(mapStatisticDTOtoFinal),
            STATISTIC_ENTITY_CONFIG,
          ),
        );
      },
      swapStatistics(): void {
        const teams = store.teamsEntities() as [TTeamFinal, TTeamFinal];

        if (!store.swapEnabled()) {
          return;
        }

        const toOtherTeam = (stat: TPlayerStatisticFinal) => {
          const moved = {
            ...stat,
            teamId: getOppositeTeamId(stat.teamId, teams),
          };
          return { ...moved, id: generatePlayerStatisticID(moved) };
        };

        patchState(
          store,
          setAllEntities(
            [...store.statisticsFirst(), ...store.statisticsSecond()].map(
              toOtherTeam,
            ),
            STATISTIC_ENTITY_CONFIG,
          ),
        );
      },
      updateAllStatisticsByTeam({
        teamId,
        statistics,
      }: {
        teamId: string;
        statistics: TPlayerStatisticFinal[];
      }): void {
        const filteredStatistics = store
          .statisticsEntities()
          .filter(stat => stat.teamId !== teamId);

        patchState(
          store,
          setAllEntities(
            [...filteredStatistics, ...statistics],
            STATISTIC_ENTITY_CONFIG,
          ),
        );
      },
    })),
  );
}
