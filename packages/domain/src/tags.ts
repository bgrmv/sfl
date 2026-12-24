/** Tags of the league (GLOSSARY: Tag, ADR 0033): English, one word in camelCase, no spaces. */
export const TAG_LABEL_MIN = 2;
export const TAG_LABEL_MAX = 40;

/** What makes two spellings one tag: the name without case. */
export const tagSlug = (label: string): string => label.toLowerCase();

const capital = (word: string) =>
  word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/**
 * The one form of a name: `#Last game of the season` → `lastGameOfTheSeason`. A name already in
 * one word keeps its capitals inside. `null` when it is not a tag: not English, digits only,
 * too short or too long.
 */
export function normalizeTagLabel(raw: string): string | null {
  const words = raw
    .normalize('NFD')
    // The marks of accents and the apostrophes go, the letters stay
    .replace(/[\u0300-\u036f'’]/g, '')
    .replace(/^[\s#]+|[\s.!?:]+$/g, '')
    .split(/[\s_-]+/)
    .filter(Boolean);
  if (!words.length) return null;

  const [first, ...rest] = words;
  const label = rest.length
    ? first.toLowerCase() + rest.map(capital).join('')
    : /^[A-Z0-9]+$/.test(first)
      ? first
      : first.charAt(0).toLowerCase() + first.slice(1);

  if (label.length < TAG_LABEL_MIN || label.length > TAG_LABEL_MAX) return null;
  return /^[a-zA-Z0-9]+$/.test(label) && /[a-zA-Z]/.test(label) ? label : null;
}

/**
 * The names in a text, as a person or a chat writes them: by commas, semicolons, lines or
 * hashtags in a row; numbers and marks of a list are dropped. What is not a tag is in `rejected`.
 */
export function parseTagList(text: string): {
  labels: string[];
  rejected: string[];
} {
  const labels = new Map<string, string>();
  const rejected: string[] = [];

  const parts = text
    .split(/[,;\n]|\s(?=#)/)
    .map(part =>
      part
        .replace(/^\s*(?:\d+[.)]\s+|[-*•]\s+)/, '')
        .replace(/[`"“”«»*]/g, '')
        .trim(),
    )
    .filter(part => part.replace(/#/g, '').trim());

  for (const part of parts) {
    const label = normalizeTagLabel(part);
    if (!label) rejected.push(part);
    else if (!labels.has(tagSlug(label))) labels.set(tagSlug(label), label);
  }
  return { labels: [...labels.values()], rejected };
}

export interface KnownTag {
  label: string;
  aliases: readonly string[];
}

export interface TagMatch<T extends KnownTag> {
  label: string;
  /** `existing`: the tag or its alias; `similar`: a likely slip of `known`; `new`: no such tag. */
  kind: 'existing' | 'similar' | 'new';
  known?: T;
}

/** Edits (insert, delete, replace) from one word to another. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        next[j - 1] + 1,
        row[j] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[b.length];
}

const digits = (s: string) => s.replace(/\D/g, '');

/** A likely slip: one edit from 6 letters, two from 9, three from 15; other numbers are other tags. */
function looksLike(a: string, b: string): boolean {
  if (digits(a) !== digits(b)) return false;
  const length = Math.min(a.length, b.length);
  const allowed = length >= 15 ? 3 : length >= 9 ? 2 : length >= 6 ? 1 : 0;
  return (
    allowed > 0 &&
    Math.abs(a.length - b.length) <= allowed &&
    distance(a, b) <= allowed
  );
}

/** Each name against the tags the league has: the person decides on the similar and the new ones. */
export function matchTags<T extends KnownTag>(
  labels: readonly string[],
  known: readonly T[],
): TagMatch<T>[] {
  const names = known.flatMap(tag =>
    [tag.label, ...tag.aliases].map(name => ({ slug: tagSlug(name), tag })),
  );
  return labels.map(label => {
    const slug = tagSlug(label);
    const same = names.find(n => n.slug === slug);
    if (same) return { label, kind: 'existing', known: same.tag };
    const near = names.find(n => looksLike(slug, n.slug));
    return near
      ? { label, kind: 'similar', known: near.tag }
      : { label, kind: 'new' };
  });
}
