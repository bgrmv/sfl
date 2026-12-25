// What the page of a player tells about the way he plays (GLOSSARY «Стиль игры», «Тяжёлые
// соперники и лучшие союзники», «Победы по цвету команды», S10.58). Pure: published games come in.
import {
  EnumTeamColor,
  type PlayerPair,
  type PlayerRecord,
  type PlayerStyleAxis,
} from '@sfl/schemas';
import type { GameOutcome, IPlayerMetadata } from './metadata.js';
import { outcomeOf, type RatingSystemKey } from './outcomes.js';
import type { RangeGameInput } from './player-range-metadata.js';

/** A game with the colours of its teams: of the first draft, then of the second. */
export interface ProfileGameInput extends RangeGameInput {
  colors?: readonly [string | null, string | null];
}

/** The games two players need together, and a player needs to be compared with. */
export const PROFILE_MIN_GAMES = 5;
/** How many opponents and allies are named. */
const PAIRS_SHOWN = 3;

type GameRow = RangeGameInput['metadata']['players'][string];

/** Played a half for each team: neither side is his. */
export const isTransfer = (row: GameRow) =>
  row.asFirstDraft && row.asSecondDraft;

export const newRecord = (): PlayerRecord => ({
  games: 0,
  won: 0,
  draws: 0,
  lost: 0,
});

export function addOutcome(record: PlayerRecord, outcome: GameOutcome) {
  record.games += 1;
  if (outcome === 'W') record.won += 1;
  if (outcome === 'D') record.draws += 1;
  if (outcome === 'L') record.lost += 1;
}

/** The games he played for one team only, that the system counts. */
function ownGames(
  games: readonly ProfileGameInput[],
  playerId: string,
  system: RatingSystemKey,
) {
  return games.flatMap(game => {
    const row = game.metadata.players?.[playerId];
    return row && !isTransfer(row) && row[system] !== null
      ? [{ game, row }]
      : [];
  });
}

/** The rivals he wins against least and the teammates he wins with most, by his own outcomes. */
export function playerPairs(
  games: readonly ProfileGameInput[],
  playerId: string,
  system: RatingSystemKey,
): { opponents: PlayerPair[]; allies: PlayerPair[] } {
  const against = new Map<string, PlayerRecord>();
  const together = new Map<string, PlayerRecord>();
  for (const { game, row } of ownGames(games, playerId, system)) {
    for (const [otherId, other] of Object.entries(game.metadata.players)) {
      if (otherId === playerId || isTransfer(other)) continue;
      const records =
        other.asFirstDraft === row.asFirstDraft ? together : against;
      const record = records.get(otherId) ?? newRecord();
      addOutcome(record, outcomeOf(row, system));
      records.set(otherId, record);
    }
  }

  // `sign` 1: the most wins first, -1: the fewest
  const top = (records: Map<string, PlayerRecord>, sign: 1 | -1) =>
    [...records]
      .filter(([, r]) => r.games >= PROFILE_MIN_GAMES)
      .sort(
        ([idA, a], [idB, b]) =>
          sign * (b.won / b.games - a.won / a.games) ||
          sign * (b.won - b.lost - (a.won - a.lost)) ||
          b.games - a.games ||
          idA.localeCompare(idB),
      )
      .slice(0, PAIRS_SHOWN)
      .map(([id, record]) => ({ playerId: id, ...record }));
  return { opponents: top(against, -1), allies: top(together, 1) };
}

/** His outcomes for the yellow team and for the red one; the old white is yellow (S10.97). */
export function colorRecords(
  games: readonly ProfileGameInput[],
  playerId: string,
  system: RatingSystemKey,
): { yellow: PlayerRecord; red: PlayerRecord } {
  const records = { yellow: newRecord(), red: newRecord() };
  for (const { game, row } of ownGames(games, playerId, system)) {
    const color = game.colors?.[row.asFirstDraft ? 0 : 1];
    const outcome = outcomeOf(row, system);
    if (color === EnumTeamColor.Red) addOutcome(records.red, outcome);
    if (color === EnumTeamColor.Yellow || color === EnumTeamColor.White)
      addOutcome(records.yellow, outcome);
  }
  return records;
}

/** How often he started in each role, the most often first; roles exist from S26/27. */
export function startingRoles(
  games: readonly RangeGameInput[],
  playerId: string,
): { role: string; games: number }[] {
  const counts = new Map<string, number>();
  for (const game of games) {
    const row = game.metadata.players?.[playerId];
    if (!row?.hasPosition || row.positional === null) continue;
    counts.set(row.hasPosition, (counts.get(row.hasPosition) ?? 0) + 1);
  }
  return [...counts]
    .map(([role, n]) => ({ role, games: n }))
    .sort((a, b) => b.games - a.games || a.role.localeCompare(b.role));
}

/**
 * The six axes of the radar, each from 0 to 1 where 1 is the best of the league. `byPlayer` is
 * what `rangePlayersMetadata` gives for the same games, `leagueGames` is how many they are.
 */
export function styleOfPlay(
  byPlayer: Readonly<Record<string, IPlayerMetadata>>,
  leagueGames: number,
  playerId: string,
  system: RatingSystemKey,
): PlayerStyleAxis[] {
  const own = byPlayer[playerId];
  if (!own) return [];
  const perGame =
    (count: (m: IPlayerMetadata) => number) => (m: IPlayerMetadata) =>
      count(m) / m.totalGames;
  const rates: [PlayerStyleAxis['axis'], (m: IPlayerMetadata) => number][] = [
    // `totalGoals` counts a goal by head twice, here it is one goal
    ['goals', perGame(m => m.totalGoals - m.totalGoalsByHead)],
    ['assists', perGame(m => m.totalAssists)],
    ['headers', perGame(m => m.totalGoalsByHead)],
    [
      'wins',
      perGame(
        m => m[`${system}RatingSystem`]?.totalWonGames ?? m.totalWonGames,
      ),
    ],
    ['mvp', perGame(m => m.totalMvp)],
    ['presence', m => m.totalGames / leagueGames],
  ];
  // Else a guest of one good game is the best of the league; a young season has few games
  const enough = Math.min(PROFILE_MIN_GAMES, Math.ceil(leagueGames / 2));
  const compared = Object.values(byPlayer).filter(m => m.totalGames >= enough);
  return rates.map(([axis, rate]) => {
    const all = compared.map(rate);
    const best = Math.max(0, ...all);
    if (!best) return { axis, value: rate(own) ? 1 : 0, average: 0 };
    return {
      axis,
      value: Math.min(1, rate(own) / best),
      average: all.reduce((sum, r) => sum + r, 0) / all.length / best,
    };
  });
}
