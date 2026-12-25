import {
  displayNames,
  type NamedPerson,
  type NameView,
  type ShownName,
} from '@sfl/domain';
import type { ClientSession, Model } from 'mongoose';

/** The signed-in read the surname, a visitor only its first letter (S10.95). */
export const nameView = (signedIn: boolean): NameView =>
  signedIn ? 'whole' : 'initial';

/** A valid token names the caller on the public routes too (S8.10). */
export const isSignedIn = (req: object): boolean =>
  Boolean((req as { user?: unknown }).user);

interface PlayerRow {
  _id: unknown;
  number?: number;
  user?: { name?: string; surname?: string; nickname?: string } | null;
}

/**
 * The names of every player of the league by the id of the player (S10.95). Always of all of
 * them: who is a namesake is known only among everybody.
 */
export async function playerNames(
  players: Model<any>,
  view: NameView,
  session: ClientSession | null = null,
): Promise<Map<string, ShownName>> {
  const rows = await players
    .find({}, { number: 1, user: 1 })
    .populate({ path: 'user', select: 'name surname nickname' })
    .session(session)
    .lean<PlayerRow[]>()
    .exec();
  return displayNames(
    rows.map((row): NamedPerson => ({
      id: String(row._id),
      number: row.number,
      name: row.user?.name,
      surname: row.user?.surname,
      nickname: row.user?.nickname,
    })),
    view,
  );
}
