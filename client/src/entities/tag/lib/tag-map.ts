import type { TagDTO } from '@sfl/schemas';

/** What the map of tags counts by. */
export const TAG_KINDS = ['All', 'Games', 'Players', 'Photos'] as const;
export type TagKind = (typeof TAG_KINDS)[number];

export function countOf(tag: TagDTO, by: TagKind): number {
  const { games, players, media } = tag.counts;
  return {
    All: games + players + media,
    Games: games,
    Players: players,
    Photos: media,
  }[by];
}

/**
 * The chips of the map: by name or alias, `#` and spaces of the query aside, without the tags
 * that have nothing of the chosen kind. By the alphabet, so that a chip keeps its place.
 */
export function shownTags(
  tags: readonly TagDTO[],
  query: string,
  by: TagKind,
): TagDTO[] {
  const asked = query.toLowerCase().replace(/[#\s_-]/g, '');
  return tags
    .filter(
      tag =>
        countOf(tag, by) > 0 &&
        [tag.label, ...tag.aliases].some(name =>
          name.toLowerCase().includes(asked),
        ),
    )
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

/** The step of the size of a chip, 1 to 4, by its share of the largest count shown. */
export function tagSize(count: number, max: number): 1 | 2 | 3 | 4 {
  const share = max > 0 ? count / max : 0;
  return share >= 0.6 ? 4 : share >= 0.35 ? 3 : share >= 0.15 ? 2 : 1;
}
