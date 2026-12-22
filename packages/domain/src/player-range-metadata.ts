/**
 * A period of the statistics (GLOSSARY «Период»): the published games from one round to
 * another, across seasons. Each player gets what a season gives for the same games, by the
 * same functions (`applyGame`, `rebuildGameSequence`), so a period of one whole season equals
 * the season, and a game before S26/27 adds nothing to the positional system (S10.127, S10.133).
 */
import {
  IGameMetadata,
  IPlayerMetadata,
  METADATA_DEFAULT,
} from './metadata.js';
import {
  applyGame,
  rebuildGameSequence,
  type SeasonSequenceGameInput,
} from './player-season-metadata.js';

/** A round of the league: the season (its end year, `2027` is S26/27) and the week. */
export interface Round {
  season: number;
  number: number;
}

/** A published game of the period with the metadata of its players. */
export interface RangeGameInput extends Round {
  id: string | { toString(): string };
  metadata: Pick<
    IGameMetadata,
    | 'scoreFirstDraft'
    | 'scoreSecondDraft'
    | 'captainFirstDraft'
    | 'captainSecondDraft'
    | 'players'
  >;
}

const ROUND = /^(\d{4})-(\d{1,2})$/;

/** `2027-4` → S26/27, week 4; `null` for anything else. */
export function parseRound(text: string): Round | null {
  const match = ROUND.exec(text.trim());
  if (!match) return null;
  const [season, number] = [Number(match[1]), Number(match[2])];
  return number >= 1 && number <= 53 ? { season, number } : null;
}

/** Negative when `a` comes before `b`. */
export const compareRounds = (a: Round, b: Round): number =>
  a.season - b.season || a.number - b.number;

/** Whether the round is in the period, both ends included. */
export const withinRange = (round: Round, from: Round, to: Round): boolean =>
  compareRounds(round, from) >= 0 && compareRounds(round, to) <= 0;

/** The metadata of every player of the games, as one season of these games. */
export function rangePlayersMetadata(
  games: readonly RangeGameInput[],
): Record<string, IPlayerMetadata> {
  const sums: Record<string, IPlayerMetadata> = {};
  const sequences: Record<string, SeasonSequenceGameInput[]> = {};

  for (const game of [...games].sort(compareRounds)) {
    for (const [playerId, input] of Object.entries(
      game.metadata.players ?? {},
    )) {
      sums[playerId] = applyGame(
        sums[playerId] ?? METADATA_DEFAULT,
        input,
        game,
      );
      (sequences[playerId] ??= []).push({
        id: game.id,
        metadata: game.metadata,
        player: input,
      });
    }
  }

  return Object.fromEntries(
    Object.entries(sums).map(([playerId, sum]) => [
      playerId,
      rebuildGameSequence(sum, sequences[playerId]),
    ]),
  );
}

/**
 * The role each player started with most often in the games (the starting position, GLOSSARY
 * «Позиция»), a tie to the latest game; `null` without a game of S26/27, the first with roles.
 */
export function mainRoles(
  games: readonly RangeGameInput[],
): Record<string, string | null> {
  const counts: Record<string, Map<string, number>> = {};
  const latest: Record<string, string> = {};
  for (const game of [...games].sort(compareRounds)) {
    for (const [playerId, input] of Object.entries(
      game.metadata.players ?? {},
    )) {
      const role = input.positional === null ? null : input.hasPosition;
      const seen = (counts[playerId] ??= new Map());
      if (!role) continue;
      seen.set(role, (seen.get(role) ?? 0) + 1);
      latest[playerId] = role;
    }
  }
  return Object.fromEntries(
    Object.entries(counts).map(([playerId, seen]) => {
      const most = Math.max(0, ...seen.values());
      const top = [...seen].filter(([, n]) => n === most).map(([r]) => r);
      return [
        playerId,
        top.length
          ? top.includes(latest[playerId])
            ? latest[playerId]
            : top[0]
          : null,
      ];
    }),
  );
}

/**
 * The side of the main role each player started on most often (GLOSSARY «Основная роль»),
 * a tie to the latest game; `null` for a role without sides or without a main role. With the
 * role it is the position the filter of the wizard knows (`DS`, `MC`; S10.113).
 */
export function mainSides(
  games: readonly RangeGameInput[],
  roles: Readonly<Record<string, string | null>>,
): Record<string, string | null> {
  const counts: Record<string, Map<string, number>> = {};
  const latest: Record<string, string> = {};
  for (const game of [...games].sort(compareRounds)) {
    for (const [playerId, input] of Object.entries(
      game.metadata.players ?? {},
    )) {
      const seen = (counts[playerId] ??= new Map());
      const side = input.hasPositionDetail;
      if (input.positional === null || !side) continue;
      if (!roles[playerId] || input.hasPosition !== roles[playerId]) continue;
      seen.set(side, (seen.get(side) ?? 0) + 1);
      latest[playerId] = side;
    }
  }
  return Object.fromEntries(
    Object.keys(roles).map(playerId => {
      const seen = counts[playerId] ?? new Map<string, number>();
      const most = Math.max(0, ...seen.values());
      const top = [...seen].filter(([, n]) => n === most).map(([s]) => s);
      const side = top.length
        ? top.includes(latest[playerId])
          ? latest[playerId]
          : top[0]
        : null;
      return [playerId, side];
    }),
  );
}
