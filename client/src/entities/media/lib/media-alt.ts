import type { MediaDTO } from '@sfl/schemas';
import { dayText } from '@shared/lib/dates';
import type { MediaTexts } from '../i18n/en';

/** Names by id: the album knows neither players nor tags, the page that opens it does. */
export type MediaNames = ReadonlyMap<string, { label: string; link: string[] }>;
export const NO_NAMES: MediaNames = new Map();

export interface MediaKnown {
  people: MediaNames;
  tags: MediaNames;
}

/**
 * What a photo is, for who does not see it and for a search (S15.24): the own caption, the number in
 * the list, the game, the day, the tags, who is on it. The names come from the page as it shows them,
 * so a hidden surname is not here either (ADR 0042).
 */
export function mediaAlt(
  t: MediaTexts,
  list: readonly MediaDTO[],
  i: number,
  { people, tags }: MediaKnown,
): string {
  const m = list[i];
  const kind = m.kind === 'video' ? t.video : t.photo;
  const labels = (ids: readonly string[], names: MediaNames) =>
    ids.flatMap(id => names.get(id)?.label ?? []);
  return [
    m.caption,
    list.length > 1
      ? `${kind} ${t.at(i + 1, list.length)}`
      : m.caption
        ? ''
        : kind,
    m.gameNumber ? t.ofGame(m.gameNumber) : '',
    // The clock of the camera is kept as if it were UTC: the day is its first part
    m.takenAt ? dayText(m.takenAt.slice(0, 10)) : '',
    ...labels(m.tagIds, tags),
    ...labels(m.playerIds, people),
  ]
    .filter(Boolean)
    .join(', ');
}
