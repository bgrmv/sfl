import { seasonLabel as labelOf } from '@sfl/domain';
import { LEAGUE_TEXTS } from '../i18n/league';

/** `2027` becomes `S26/27`, the career is `All time` in the language of the page (GLOSSARY: Сезон). */
export const seasonLabel = (key: string): string =>
  key === 'all' ? LEAGUE_TEXTS().allTime.name : labelOf(Number(key));

/** A label that is not of a season is the career, in whatever language it was shown. */
export const seasonKeyOf = (label: string): string => {
  const end = /^S\d\d\/(\d\d)$/.exec(label)?.[1];
  return end ? `20${end}` : 'all';
};
