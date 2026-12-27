import { BadRequestException } from '@nestjs/common';
import type { StoryAuthorOption } from '@sfl/schemas';
import { Connection, Types } from 'mongoose';

import { playersOf } from './players-of';
import {
  FORMER_USER,
  PERSON_NAME_FIELDS,
  staffName,
  visitorName,
  type PersonNameFields,
} from './visitor-name';

type Person = PersonNameFields & { _id: unknown; deceasedAt?: Date | null };

export interface NamedAuthor extends StoryAuthorOption {
  deceased: boolean;
  /** The player of the author: the page takes the hint at the name from him (S10.95). */
  playerId?: string;
}

/** Who may be chosen: not the blocked or the archived; a deceased person wrote old stories (S8.32). */
export const CHOOSABLE = { blockedAt: null, archivedAt: null };

/** The people by the name under a story; an account with nothing to show is left out. */
async function named(
  connection: Connection,
  filter: Record<string, unknown>,
  nameOf = visitorName,
): Promise<NamedAuthor[]> {
  // Not `lean()` for the ids: a plain read gives a UUID as binary, `String` of a document reads it
  const users = await connection
    .model('User')
    .find(filter, `${PERSON_NAME_FIELDS} deceasedAt`)
    .exec();
  if (!users.length) return [];
  return users.flatMap((u: any) => {
    const person = u as Person;
    const id = String(person._id);
    const name = nameOf(person);
    return name === FORMER_USER
      ? []
      : [{ id, name, deceased: !!person.deceasedAt }];
  });
}

/** Who may sign a story (S10.132), by the whole name, for the staff: every account that is not blocked or archived and has a name to show. */
export async function storyAuthorOptions(
  connection: Connection,
): Promise<StoryAuthorOption[]> {
  const options = await named(connection, CHOOSABLE, staffName);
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
  const keys = unique.map(id => new Types.UUID(id));
  const found = await named(connection, { _id: { $in: keys } });
  const players = await playersOf(connection, keys);
  const authors = new Map(
    found.map(o => [o.id, { ...o, playerId: players.get(o.id) }]),
  );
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
