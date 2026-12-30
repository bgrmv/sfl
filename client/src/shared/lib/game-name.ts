import { friendlyDay } from '@sfl/domain';

/**
 * "Game 5", or "Friendly game" (S10.228): a friendly one has a day instead of a number. For the
 * pages in English only, the translated ones have `LEAGUE_TEXTS().game`.
 */
export const gameName = (number: number | string): string =>
  friendlyDay(Number(number)) ? 'Friendly game' : `Game ${number}`;
