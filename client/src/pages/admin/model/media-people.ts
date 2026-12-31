import { computed, type Signal } from '@angular/core';
import type { IGameDTO } from '@entities/game';
import {
  adminNameOf,
  adminNickname,
  gamesToActivity,
  offeredPlayers,
  playerOptions,
  type PlayersStore,
} from '@entities/player';
import { leagueActivity } from '@sfl/domain';
import type { SelectOption } from '@shared/ui/kit';
import type { MarkedPlayer } from '../ui/game-media-strip.component';

/** Who may be on a photo: who played the game, and everybody of the league. */
export function peopleToMark(
  playersStore: InstanceType<typeof PlayersStore>,
  /** The games of the season of the photo. */
  games: () => readonly IGameDTO[],
  gameId: () => string | null,
): {
  squad: Signal<MarkedPlayer[]>;
  everybody: Signal<SelectOption[]>;
} {
  const squad = computed(() => {
    const id = gameId();
    const game = id ? games().find(g => g.id === id) : undefined;
    const players = new Map(playersStore.playersEntities().map(p => [p.id, p]));
    return [...new Set((game?.statistics ?? []).map(s => s.playerId))].map(
      playerId => {
        const player = players.get(playerId);
        return {
          id: playerId,
          label: player ? adminNameOf(player) : 'Player',
          nickname: player ? adminNickname(player) : '',
        };
      },
    );
  });
  /** Active on the day of the last game of the season: photos of old seasons show those who played then. */
  const everybody = computed(() => {
    const played = gamesToActivity(games());
    const lastDay = Math.max(...played.map(g => g.playedAt.getTime()));
    return playerOptions(offeredPlayers(playersStore.playersEntities()), {
      activity: leagueActivity(
        played,
        new Date(Math.min(Date.now(), played.length ? lastDay : Infinity)),
      ),
      recent: 'active',
    });
  });
  return { squad, everybody };
}
