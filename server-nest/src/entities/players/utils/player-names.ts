import { displayNames, type NamedPerson } from '@sfl/domain';
import type { ClientSession, Model } from 'mongoose';
import {
  PERSON_NAME_FIELDS,
  type PersonNameFields,
} from '../../users/visitor-name';

/** A valid token names the caller on the public routes too (S8.10). */
export const isSignedIn = (req: object): boolean =>
  Boolean((req as { user?: unknown }).user);

/** What a player is called (GLOSSARY: Показ имени, S10.95). */
export interface PlayerNames {
  /** For the whole site: "Ivan Petrov", or "Ivan P." when the person hid the surname (S10.168). */
  displayName: string;
  /** "Ivan Petrov", for the admin area only. */
  wholeName: string;
}

interface PlayerRow {
  _id: unknown;
  number?: number;
  user?: PersonNameFields | null;
}

/**
 * The names of every player of the league by the id of the player (S10.95). Always of all of
 * them: who is a namesake is known only among everybody.
 */
export async function playerNames(
  players: Model<any>,
  session: ClientSession | null = null,
): Promise<Map<string, PlayerNames>> {
  const rows = await players
    .find({}, { number: 1, user: 1 })
    .populate({ path: 'user', select: PERSON_NAME_FIELDS })
    .session(session)
    .lean<PlayerRow[]>()
    .exec();
  const people = rows.map((row): NamedPerson => ({
    id: String(row._id),
    number: row.number,
    name: row.user?.name,
    surname: row.user?.surname,
    nickname: row.user?.nickname,
    surnameHidden: row.user?.surnameHidden,
    nicknameHidden: row.user?.nicknameHidden,
  }));
  const shown = displayNames(people, 'site');
  const whole = displayNames(people, 'staff');
  return new Map(
    people.map(({ id }) => [
      id,
      { displayName: shown.get(id)!, wholeName: whole.get(id)! },
    ]),
  );
}
