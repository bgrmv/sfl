import { seasonLabel as labelOf } from '@sfl/domain';

/** `2027` becomes `S26/27`, the career is `All time` (GLOSSARY: Сезон). */
export const ALL_TIME_LABEL = 'All time';

export const seasonLabel = (key: string): string =>
  key === 'all' ? ALL_TIME_LABEL : labelOf(Number(key));

export const seasonKeyOf = (label: string): string =>
  label === ALL_TIME_LABEL ? 'all' : `20${label.slice(-2)}`;
