/** The paragraphs of a plain text: an empty line starts a new one, a line break stays inside. */
export const paragraphsOf = (text: string): string[] =>
  text
    .split(/\r?\n[^\S\n]*\r?\n/)
    .map(part => part.trim())
    .filter(Boolean);

/** The beginning of a plain text up to `max` characters, ending at a whole word and "…". */
export function textPreview(
  text: string,
  max: number,
): { text: string; cut: boolean } {
  const whole = text.trim();
  // By characters, not by UTF-16 units: an emoji is not halved
  const chars = Array.from(whole);
  if (chars.length <= max) return { text: whole, cut: false };
  const head = chars.slice(0, max).join('');
  const midWord = /[\p{L}\p{N}]/u.test(chars[max]);
  const words = midWord ? head.replace(/\s+\S*$/, '') : head;
  return { text: `${words.replace(/[\s.,;:–—-]+$/, '')}…`, cut: true };
}
