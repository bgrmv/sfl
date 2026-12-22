/** What the name of the author of a story is made of (GLOSSARY: Автор истории, S10.132). */
export interface StoryAuthorPerson {
  name?: string | null;
  surname?: string | null;
  /** The nickname of the linked player, else of the account. */
  nickname?: string | null;
}

/**
 * The name under a story: "Ivo P. (Ivo11)". The surname is never shown whole, only its first
 * letter; without a first name the nickname stands alone. `undefined`: nothing to show.
 */
export function storyAuthorName(person: StoryAuthorPerson): string | undefined {
  const name = person.name?.trim() ?? '';
  const surname = person.surname?.trim() ?? '';
  const nickname = person.nickname?.trim() ?? '';
  if (!name) return nickname || undefined;
  const initial = surname ? ` ${[...surname][0].toLocaleUpperCase()}.` : '';
  return `${name}${initial}${nickname ? ` (${nickname})` : ''}`;
}
