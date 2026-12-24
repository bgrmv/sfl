import { matchTags, parseTagList, tagSlug } from '@sfl/domain';
import type { TagDTO } from '@sfl/schemas';

/** One name of the pasted list and what the person decided about it. */
export interface TagChoice {
  /** The name as it came, in the form of a tag. */
  label: string;
  kind: 'existing' | 'similar' | 'new';
  known?: TagDTO;
  /** The name that will be put on the record; `null`: left out. */
  take: string | null;
}

/**
 * A pasted text against the tags of the league (S14.3): the known ones are taken at once, a new
 * name waits for the person, a likely slip offers the known tag. What the record has already is
 * left out.
 */
export function tagChoices(
  text: string,
  known: readonly TagDTO[],
  current: readonly string[],
): { choices: TagChoice[]; rejected: string[] } {
  const { labels, rejected } = parseTagList(text);
  const seen = new Set(current.map(tagSlug));
  const choices: TagChoice[] = [];
  for (const match of matchTags(labels, known)) {
    const name = match.kind === 'existing' ? match.known!.label : match.label;
    if (seen.has(tagSlug(name))) continue;
    seen.add(tagSlug(name));
    choices.push({
      label: match.label,
      kind: match.kind,
      ...(match.known ? { known: match.known } : {}),
      take: match.kind === 'new' ? null : match.known!.label,
    });
  }
  return { choices, rejected };
}

/** The names to put on the record: what it has and what was taken, each once. */
export function chosenLabels(
  current: readonly string[],
  choices: readonly TagChoice[],
): string[] {
  const names = [...current, ...choices.flatMap(c => (c.take ? [c.take] : []))];
  return [...new Map(names.map(name => [tagSlug(name), name])).values()];
}
