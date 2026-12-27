import { TPlayerFinal } from './player';
import {
  patchState,
  signalStoreFeature,
  type,
  withMethods,
} from '@ngrx/signals';
import { addEntity, type NamedEntityState } from '@ngrx/signals/entities';
import { PLAYERS_ENTITY_CONFIG } from './players.entity';

/**
 * Command side: a player created in a dialog enters the list without a new load.
 * The other changes are made in the card of the player, `/admin/players/:id` (S10.106).
 */
export function withPlayersCommands() {
  return signalStoreFeature(
    { state: type<NamedEntityState<TPlayerFinal, 'players'>>() },
    withMethods(store => ({
      add(player: TPlayerFinal): void {
        patchState(store, addEntity(player, PLAYERS_ENTITY_CONFIG));
      },
    })),
  );
}
