import { GAME_ADDITIONS } from '@sfl/schemas';

import type { VersionContent } from './game-history.js';

/** The part of a version the confirmations are given for: all of it but the additions. */
const confirmed = (content: VersionContent) =>
  JSON.stringify({
    ...content,
    marks: Object.entries(content.marks)
      .filter(([field]) => !GAME_ADDITIONS.some(name => name === field))
      .sort(([a], [b]) => a.localeCompare(b)),
  });

/**
 * Whether a save changed nothing the confirmations are for (GLOSSARY: Дополнения матча, S10.226).
 * A field nobody named an addition is confirmed; the order of the rows is too, it is the draft.
 */
export function onlyAdditionsChanged(
  before: VersionContent,
  after: VersionContent,
): boolean {
  return confirmed(before) === confirmed(after);
}
