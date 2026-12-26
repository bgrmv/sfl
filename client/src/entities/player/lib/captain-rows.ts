import {
  captainForm,
  captainRecord,
  seasonMetadata,
  type PlayerLike,
  type RatingSystem,
  type SeasonKey,
} from './player-stats';

/** With fewer games as captain the win rate says little: such captains go after the rest. */
const ENOUGH_GAMES = 5;

/** The captains of a season by win rate; only the games they led count (S10.165). */
export function captainRows<T extends PlayerLike>(
  players: readonly T[],
  key: SeasonKey,
  system: RatingSystem,
) {
  return players
    .flatMap(player => {
      const m = seasonMetadata(player, key);
      const record = m && captainRecord(m, system);
      return m && record?.games
        ? [
            {
              player,
              id: player.id,
              name: player.displayName,
              no: player.number ?? null,
              ...record,
              enough: record.games >= ENOUGH_GAMES,
              ...captainForm(m, system),
            },
          ]
        : [];
    })
    .sort(
      (a, b) =>
        Number(b.enough) - Number(a.enough) ||
        b.rate - a.rate ||
        b.games - a.games,
    )
    .map((r, i) => ({ ...r, rank: i + 1 }));
}
