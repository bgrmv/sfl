import { EnumGameStatus, type GameKind } from '@sfl/schemas';

/** A game saved before the kinds has none: it is of the league. */
export interface KindOfGame {
  kind?: GameKind | null;
}

export const isFriendly = (game: KindOfGame | null | undefined): boolean =>
  game?.kind === 'friendly';

/** The one rule of what counts (GLOSSARY: Дружеская игра, S10.227): a published game of the league. */
export const countsInLeague = (
  game: (KindOfGame & { status?: string }) | null | undefined,
): boolean => game?.status === EnumGameStatus.Published && !isFriendly(game);

/**
 * The number of a friendly game is its day, `20261231`: never a week of a season, so it takes the
 * number of no game of the league, and the game keeps an address made of its season and number.
 */
export const friendlyNumber = (playedAt: Date): number =>
  playedAt.getUTCFullYear() * 10_000 +
  (playedAt.getUTCMonth() + 1) * 100 +
  playedAt.getUTCDate();

/**
 * The id an invited player has in the rows of a game (S10.229): the first 24 digits of his account,
 * in the form of the id of a player, so the same person has the same id in every game.
 */
export const invitedRowId = (userId: string): string =>
  userId.toLowerCase().replaceAll('-', '').slice(0, 24);

/** `2026-12-31` of the number of a friendly game; `null` for any other number. */
export function friendlyDay(number: number): string | null {
  const parts = /^(\d{4})(\d{2})(\d{2})$/.exec(String(number));
  if (!parts) return null;
  const day = parts.slice(1).join('-');
  const date = new Date(`${day}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === day
    ? day
    : null;
}
