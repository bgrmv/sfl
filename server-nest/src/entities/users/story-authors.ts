import { BadRequestException } from '@nestjs/common';
import { storyAuthorName } from '@sfl/domain';
import type { StoryAuthorOption } from '@sfl/schemas';
import { Connection, Types } from 'mongoose';

/** The name of an author whose account is gone (S10.92, S10.132). */
export const FORMER_USER = 'Former user';

interface Person {
  _id: unknown;
  name?: string;
  surname?: string;
  nickname?: string;
  deceasedAt?: Date | null;
}

export interface NamedAuthor extends StoryAuthorOption {
  deceased: boolean;
}

/** Who may be chosen: not the blocked or the archived; a deceased person wrote old stories (S8.32). */
export const CHOOSABLE = { blockedAt: null, archivedAt: null };

/** The people with the nickname of their player, else of the account (`storyAuthorName`). */
async function named(
  connection: Connection,
  filter: Record<string, unknown>,
): Promise<NamedAuthor[]> {
  // Not `lean()` for the ids: a plain read gives a UUID as binary, `String` of a document reads it
  const users = await connection
    .model('User')
    .find(filter, 'name surname nickname deceasedAt')
    .exec();
  if (!users.length) return [];
  const players = await connection
    .model('Player')
    .find({ user: { $in: users.map(u => u._id) } }, 'nickname user')
    .exec();
  const playerNick = new Map(
    players.map((p: any) => [String(p.user), p.nickname as string] as const),
  );
  return users.flatMap((u: any) => {
    const person = u as Person;
    const id = String(person._id);
    const name = storyAuthorName({
      name: person.name,
      surname: person.surname,
      nickname: playerNick.get(id) || person.nickname,
    });
    return name ? [{ id, name, deceased: !!person.deceasedAt }] : [];
  });
}

/** Who may sign a story (S10.132): every account that is not blocked or archived and has a name to show. */
export async function storyAuthorOptions(
  connection: Connection,
): Promise<StoryAuthorOption[]> {
  const options = await named(connection, CHOOSABLE);
  return options
    .map(({ id, name }) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The names of the authors by id; a deleted account or one without a name is a former user. */
export async function storyAuthorNames(
  connection: Connection,
  ids: readonly string[],
): Promise<Map<string, NamedAuthor>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const found = await named(connection, {
    _id: { $in: unique.map(id => new Types.UUID(id)) },
  });
  const authors = new Map(found.map(o => [o.id, o]));
  return new Map(
    unique.map(id => [
      id,
      authors.get(id) ?? { id, name: FORMER_USER, deceased: false },
    ]),
  );
}

/**
 * A story is signed only by an account that may sign it: 400 otherwise. The author the game
 * has already (`kept`) stays, whatever became of the account (S8.32).
 */
export async function assertStoryAuthor(
  connection: Connection,
  id: string | null | undefined,
  kept?: string | null,
) {
  if (!id || id === kept) return;
  const [option] = await named(connection, {
    _id: new Types.UUID(id),
    ...CHOOSABLE,
  });
  if (!option) {
    throw new BadRequestException(
      'The author of the story is an account of the site that is not blocked or archived',
    );
  }
}
