import { seasonOf } from './season-calendar.js';

/** The mark «New» stays for so many first games of the career (GLOSSARY «Новичок»). */
export const NEWCOMER_GAMES = 5;

/**
 * A newcomer: fewer than five published games in the career. The first year in the league,
 * when the staff wrote it, wins: the games of the old players are still being entered.
 */
export function isNewcomer(
  { games, startYear }: { games: number; startYear?: number | null },
  today: Date,
): boolean {
  if (games >= NEWCOMER_GAMES) return false;
  // A season is named by its end year and begins in December of the year before
  return !startYear || startYear >= seasonOf(today) - 1;
}
