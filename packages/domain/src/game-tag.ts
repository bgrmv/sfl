import { friendlyDay, friendlyNumber } from './game-kind.js';
import { seasonLabel, seasonOf } from './season-calendar.js';

/** A season has 53 Saturdays at most. */
const LAST_GAME = 53;

/**
 * The narrowest tag a photo or a video has by itself (GLOSSARY: Own tag, S15.26): `S26/27-43`,
 * without a game `S26/27`, without a season nothing. A friendly game has its day,
 * `2026-12-31` (S10.227). It is made of the links of the file and never stored.
 */
export function gameTag(
  season: number | null | undefined,
  number?: number | null,
): string {
  if (!season) return '';
  const day = number ? friendlyDay(number) : null;
  if (day) return day;
  return number ? `${seasonLabel(season)}-${number}` : seasonLabel(season);
}

/** The address of the same tag: `/tags/s26-27-43` (S15.29). */
export const gameTagSlug = (season: number, number?: number | null): string =>
  gameTag(season, number).toLowerCase().replace('/', '-');

export interface OwnTag {
  label: string;
  slug: string;
}

/**
 * All the own tags of a file, from the wide one to the narrow one (S15.34): the season, then the
 * season with the game. Without a game only the season, without a season none.
 */
export function gameTags(
  season: number | null | undefined,
  number?: number | null,
): OwnTag[] {
  if (!season) return [];
  return (number ? [null, number] : [null]).map(n => ({
    label: gameTag(season, n),
    slug: gameTagSlug(season, n),
  }));
}

/** How people write the same tag: a list that is searched by a part of the text finds it by any. */
export function gameTagSpellings(season: number, number?: number): string[] {
  const day = number === undefined ? null : friendlyDay(number);
  if (day) return [day, day.split('-').reverse().join('.')];
  const years = seasonLabel(season).slice(1);
  const names = [
    `S${years}`,
    `S${years.replace('/', '-')}`,
    `${season - 1}/${season}`,
    `${season - 1}-${season}`,
    String(season),
  ];
  return number === undefined
    ? names
    : names.flatMap(name => [`${name}-${number}`, `${name} ${number}`]);
}

const SEASON =
  /^s?(\d{4}|\d{2})[/-](\d{4}|\d{2})(?!\d)|^(20\d{2}|s\d{2})(?!\d)/;
const NUMBER = /^[\s,-]*(?:game|матч|игра|spēle)?\s*[#№]?\s*(\d{1,2})$/;

/**
 * What a person looks for: `26-27 43`, `2027-43`, `S26/27`, `43`. A year alone is the season that
 * ends in it. `null`: it is neither a season nor a game.
 */
export function readGameTag(
  text: string,
): { season?: number; number?: number } | null {
  let rest = text
    .trim()
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/^#\s*/, '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(rest)) {
    const day = Number(rest.replace(/-/g, ''));
    if (!friendlyDay(day)) return null;
    const date = new Date(`${rest}T00:00:00.000Z`);
    return { season: seasonOf(date), number: friendlyNumber(date) };
  }
  const found: { season?: number; number?: number } = {};

  const years = SEASON.exec(rest);
  if (years) {
    const [all, from, to, end] = years;
    const year = (part: string) => 2000 + Number(part.slice(-2));
    // `2027-43`: not two years in a row, so it is a season and a game
    const pair = from !== undefined && year(to) === year(from) + 1;
    if (pair || end) {
      found.season = year(pair ? to : end);
      rest = rest.slice(all.length);
    } else if (from.length === 4) {
      found.season = year(from);
      rest = rest.slice(rest.indexOf(from) + 4);
    } else {
      return null;
    }
    if (!rest) return found;
  }
  const number = Number(NUMBER.exec(rest)?.[1]);
  if (!(number >= 1 && number <= LAST_GAME)) return null;
  return { ...found, number };
}
