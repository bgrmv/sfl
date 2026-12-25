import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  fanTallies,
  rankFans,
  storyAuthorName,
  type FanTally,
} from '@sfl/domain';
import type { FanInput, FanOption, GameFan, TopFan } from '@sfl/schemas';
import { Connection, Types } from 'mongoose';

import { CHOOSABLE, FORMER_USER } from './story-authors';

/** A fan of a published game this long ago is in the group Recent (GLOSSARY: Болельщик). */
const RECENT_MONTHS = 6;

interface PersonDoc {
  _id: unknown;
  name?: string;
  surname?: string;
  nickname?: string;
  email?: string | null;
  roles?: unknown[];
  blockedAt?: Date | null;
  archivedAt?: Date | null;
  deceasedAt?: Date | null;
}

/** What the answers say of a person: the name to show and the player. */
export interface FanPerson {
  name: string;
  playerId: string | null;
  deceased: boolean;
}

const uuids = (ids: readonly string[]) =>
  [...new Set(ids.filter(Boolean))].map(id => new Types.UUID(id));

/** The players of the people, by the id of the account. Not `lean()`: a UUID reads as binary. */
async function playersOf(connection: Connection, userIds: unknown[]) {
  if (!userIds.length)
    return new Map<string, { id: string; nickname: string }>();
  const players = await connection
    .model('Player')
    .find({ user: { $in: userIds } }, 'nickname user')
    .exec();
  return new Map(
    players.map((p: any) => [
      String(p.user),
      { id: String(p._id), nickname: p.nickname as string },
    ]),
  );
}

/**
 * The people of many games at once (S10.141): one read of the accounts and one of the players.
 * The public name is the nickname of the player, else "Anna O." (`storyAuthorName`): never the
 * whole surname. A deleted account is a former user.
 */
export async function peopleOf(
  connection: Connection,
  ids: readonly string[],
): Promise<Map<string, FanPerson>> {
  const keys = uuids(ids);
  if (!keys.length) return new Map();
  const users = (await connection
    .model('User')
    .find({ _id: { $in: keys } }, 'name surname nickname deceasedAt')
    .exec()) as unknown as PersonDoc[];
  const players = await playersOf(
    connection,
    users.map(u => u._id),
  );
  const people = new Map<string, FanPerson>();
  for (const u of users) {
    const id = String(u._id);
    const player = players.get(id);
    people.set(id, {
      name:
        player?.nickname ||
        storyAuthorName({
          name: u.name,
          surname: u.surname,
          nickname: u.nickname,
        }) ||
        FORMER_USER,
      playerId: player?.id ?? null,
      deceased: !!u.deceasedAt,
    });
  }
  return people;
}

/** The fans in the order the game keeps them, with their names. */
export function namedFans(
  ids: readonly string[],
  people: ReadonlyMap<string, FanPerson>,
): GameFan[] {
  return ids.map(userId => {
    const person = people.get(String(userId));
    return {
      userId: String(userId),
      name: person?.name ?? FORMER_USER,
      playerId: person?.playerId ?? null,
      ...(person?.deceased ? { deceased: true } : {}),
    };
  });
}

async function userRoleId(connection: Connection) {
  const role = await connection
    .model('Role')
    .findOne({ name: 'USER' }, '_id')
    .lean<{ _id: unknown }>()
    .exec();
  return role ? String(role._id) : null;
}

/**
 * A person written down by name ("Add fan"): no role, no sign-in address, a name and a surname.
 * A deleted account (S8.20) has no name left, so it is not one.
 */
const writtenDown = (person: PersonDoc) =>
  !person.roles?.length &&
  !person.email &&
  !!person.name?.trim() &&
  !!person.surname?.trim();

/** The same in a query of the accounts. */
const WRITTEN_DOWN = {
  'roles.0': { $exists: false },
  email: null,
  name: { $gt: '' },
  surname: { $gt: '' },
};

/** May the person be a fan: a player, a signed-in user or a person written down (owner 2026-12-24). */
const mayBeFan = (
  person: PersonDoc,
  hasPlayer: boolean,
  userRole: string | null,
) =>
  hasPlayer ||
  writtenDown(person) ||
  (!!userRole && (person.roles ?? []).some(r => String(r) === userRole));

/**
 * Every fan of a saved game is a person who may be one and is not blocked or archived, and no
 * fan plays in the squads of the same game: 400 otherwise. A fan the game has already (`kept`)
 * stays, whatever became of the account (S8.32).
 */
export async function assertFans(
  connection: Connection,
  fanIds: readonly string[] | undefined,
  statistics: readonly { playerId: unknown }[],
  kept: readonly string[] = [],
) {
  if (!fanIds?.length) return;
  const users = (await connection
    .model('User')
    .find(
      { _id: { $in: uuids(fanIds) } },
      'roles blockedAt archivedAt email name surname',
    )
    .exec()) as unknown as PersonDoc[];
  const players = await playersOf(
    connection,
    users.map(u => u._id),
  );
  const userRole = await userRoleId(connection);
  const found = new Map(users.map(u => [String(u._id), u]));
  const playing = new Set(statistics.map(s => String(s.playerId)));
  for (const id of new Set(fanIds)) {
    const person = found.get(id);
    const player = players.get(id);
    const may =
      !!person &&
      !person.blockedAt &&
      !person.archivedAt &&
      mayBeFan(person, !!player, userRole);
    if (!may && !kept.includes(id)) {
      throw new BadRequestException(
        'A fan is a player, a signed-in user or a fan of the site, not blocked or archived',
      );
    }
    if (player && playing.has(player.id)) {
      throw new BadRequestException(
        'A player of the squads is not a fan of the same game',
      );
    }
  }
}

/** The games that count for a fan: published and not deleted. */
const COUNTED_GAMES = { status: 'published', deletedAt: null };

/**
 * The games the people came to as fans (S10.141), by season and over the career: one read of
 * the counted games where they are fans. A fan belongs to a game, so the mark is this count.
 */
export async function fanTalliesOf(
  connection: Connection,
  userIds: readonly string[],
): Promise<Map<string, FanTally>> {
  const ids = [...new Set(userIds.filter(Boolean).map(String))];
  if (!ids.length) return new Map();
  const games = await connection
    .model('Game')
    .find({ ...COUNTED_GAMES, fanIds: { $in: ids } }, 'season fanIds')
    .lean<{ season: number; fanIds?: string[] }[]>()
    .exec();
  return fanTallies(games, ids);
}

/**
 * The best fans (S10.141): over the career, or in one season. One read of the counted games
 * with fans, the ranking in `@sfl/domain`, then the public names: never a whole surname.
 */
export async function topFans(
  connection: Connection,
  { season, limit }: { season?: number; limit: number },
): Promise<TopFan[]> {
  const games = await connection
    .model('Game')
    .find(
      {
        ...COUNTED_GAMES,
        ...(season === undefined ? {} : { season }),
        'fanIds.0': { $exists: true },
      },
      'season fanIds',
    )
    .lean<{ season: number; fanIds?: string[] }[]>()
    .exec();
  const ranked = rankFans(fanTallies(games), season).slice(0, limit);
  const people = await peopleOf(
    connection,
    ranked.map(r => r.userId),
  );
  return ranked.map(r => {
    const person = people.get(r.userId);
    return {
      userId: r.userId,
      name: person?.name ?? FORMER_USER,
      playerId: person?.playerId ?? null,
      games: r.games,
      ...(person?.deceased ? { deceased: true } : {}),
    };
  });
}

/** The name in the wizard: whole, to tell people apart; `Ivan "Ace" Petrov` for a player. */
const fullLabel = (person: PersonDoc, nickname?: string) => {
  const name = person.name?.trim() ?? '';
  const surname = person.surname?.trim() ?? '';
  const parts = nickname
    ? [name, `"${nickname}"`, surname]
    : [name, surname || person.nickname?.trim() || ''];
  return parts.filter(Boolean).join(' ') || nickname || FORMER_USER;
};

/**
 * Who may be chosen as a fan (S10.141): the people with a player, the signed-in users and the
 * people written down, not blocked or archived. Recent: a fan of a published game in the last six months.
 */
export async function fanOptions(connection: Connection): Promise<FanOption[]> {
  const userRole = await userRoleId(connection);
  const playerUsers = await connection
    .model('Player')
    .find({}, 'nickname user')
    .exec();
  const players = new Map(
    playerUsers.map((p: any) => [
      String(p.user),
      { id: String(p._id), nickname: p.nickname as string },
    ]),
  );
  const users = (await connection
    .model('User')
    .find(
      {
        ...CHOOSABLE,
        $or: [
          { _id: { $in: playerUsers.map((p: any) => p.user) } },
          WRITTEN_DOWN,
          ...(userRole ? [{ roles: new Types.ObjectId(userRole) }] : []),
        ],
      },
      'name surname nickname roles',
    )
    .exec()) as unknown as PersonDoc[];

  const since = new Date();
  since.setMonth(since.getMonth() - RECENT_MONTHS);
  const recent = new Set(
    (
      (await connection
        .model('Game')
        .distinct('fanIds', { ...COUNTED_GAMES, playedAt: { $gte: since } })
        .exec()) as unknown[]
    ).map(String),
  );

  return users
    .map(u => {
      const id = String(u._id);
      const player = players.get(id);
      const kind: FanOption['kind'] = player
        ? 'player'
        : userRole && (u.roles ?? []).some(r => String(r) === userRole)
          ? 'user'
          : 'fan';
      return {
        userId: id,
        label: fullLabel(u, player?.nickname),
        playerId: player?.id ?? null,
        kind,
        recent: recent.has(id),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A new fan (S10.141): a person written down by name, without a sign-in and without a role. The
 * same name among such people again is a conflict: the person is chosen from the list.
 */
export async function createFan(
  connection: Connection,
  input: FanInput,
): Promise<FanOption> {
  const users = connection.model('User');
  const same = (await users
    .find(
      {
        name: new RegExp(`^${escape(input.name)}$`, 'i'),
        surname: new RegExp(`^${escape(input.surname)}$`, 'i'),
        $or: [{ email: null }, { email: { $exists: false } }],
      },
      '_id',
    )
    .exec()) as unknown as PersonDoc[];
  const withPlayer = await playersOf(
    connection,
    same.map(u => u._id),
  );
  if (same.some(u => !withPlayer.has(String(u._id)))) {
    throw new ConflictException(
      'This fan is already written down: choose him from the list',
    );
  }
  const created = (await users.create({
    name: input.name,
    surname: input.surname,
    roles: [],
  })) as unknown as { _id: unknown };
  return {
    userId: String(created._id),
    label: `${input.name} ${input.surname}`,
    playerId: null,
    kind: 'fan',
    recent: false,
  };
}
