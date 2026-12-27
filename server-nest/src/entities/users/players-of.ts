import type { Connection } from 'mongoose';

/** The players of the people, by the id of the account. Not `lean()`: a UUID reads as binary. */
export async function playersOf(connection: Connection, userIds: unknown[]) {
  if (!userIds.length) return new Map<string, string>();
  const players = await connection
    .model('Player')
    .find({ user: { $in: userIds } }, 'user')
    .exec();
  return new Map(players.map((p: any) => [String(p.user), String(p._id)]));
}
