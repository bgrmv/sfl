import { BadRequestException } from '@nestjs/common';
import { invitedRowId, isFriendly, type KindOfGame } from '@sfl/domain';
import type { InvitedPlayer } from '@sfl/schemas';
import { Connection, Types } from 'mongoose';

import {
  type FanPerson,
  type PersonDoc,
  userRoleId,
  uuids,
  writtenDown,
} from './fans';
import { playersOf } from './players-of';
import { FORMER_USER } from './visitor-name';

/** An invited player as the game keeps him: the id in the rows and the account. */
export interface InvitedRef {
  id: string;
  userId: string;
}

/** The invited players with their names for the answer (S10.229). */
export function namedInvited(
  invited: readonly InvitedRef[],
  people: ReadonlyMap<string, FanPerson>,
): InvitedPlayer[] {
  return invited.map(({ id, userId }) => {
    const person = people.get(userId);
    return {
      id,
      userId,
      name: person?.name ?? FORMER_USER,
      playerId: person?.playerId ?? null,
      ...(person?.deceased ? { deceased: true } : {}),
    };
  });
}

/**
 * Who stands in the rows of a friendly game (S10.229, GLOSSARY: Приглашённый игрок): a player of
 * the league or an invited person, that is somebody written down by name or a signed-in user, with
 * no player, not blocked or archived. 400 otherwise. Who is in the game already (`kept`) stays,
 * also when he has become a player since. The league invites nobody.
 */
export async function assertInvited(
  connection: Connection,
  game: KindOfGame & {
    invited?: readonly InvitedRef[];
    fanIds?: readonly string[];
    statistics?: readonly { playerId: unknown }[];
  },
  kept: readonly InvitedRef[] = [],
) {
  const invited = game.invited ?? [];
  if (!isFriendly(game)) {
    if (invited.length) {
      throw new BadRequestException(
        'Invited players take part in friendly games only',
      );
    }
    return;
  }
  const rows = new Set((game.statistics ?? []).map(s => String(s.playerId)));
  const ids = new Set(invited.map(i => i.id));
  if (ids.size !== invited.length) {
    throw new BadRequestException('An invited player is named once in a game');
  }
  if (invited.some(i => game.fanIds?.includes(i.userId))) {
    throw new BadRequestException(
      'A player of the squads is not a fan of the same game',
    );
  }
  const others = [...rows].filter(id => !ids.has(id));
  if (others.length) {
    const known = await connection
      .model('Player')
      .countDocuments({
        _id: { $in: others.map(id => new Types.ObjectId(id)) },
      })
      .exec();
    if (known !== others.length) {
      throw new BadRequestException(
        'A player of the squads is neither a player of the league nor invited',
      );
    }
  }
  const fresh = invited.filter(
    i => !kept.some(k => k.id === i.id && k.userId === i.userId),
  );
  if (!fresh.length) return;
  const users = (await connection
    .model('User')
    .find(
      { _id: { $in: uuids(fresh.map(i => i.userId)) } },
      'roles blockedAt archivedAt email name surname',
    )
    .exec()) as unknown as PersonDoc[];
  const found = new Map(users.map(u => [String(u._id), u]));
  const [players, userRole] = await Promise.all([
    playersOf(
      connection,
      users.map(u => u._id),
    ),
    userRoleId(connection),
  ]);
  for (const { id, userId } of fresh) {
    const person = found.get(userId);
    const may =
      id === invitedRowId(userId) &&
      !!person &&
      !person.blockedAt &&
      !person.archivedAt &&
      !players.has(userId) &&
      (writtenDown(person) ||
        (person.roles ?? []).some(r => String(r) === userRole));
    if (!may) {
      throw new BadRequestException(
        'An invited player is a person without a player of the league, not blocked or archived',
      );
    }
  }
}
