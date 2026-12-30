import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ClientSession, Connection, mongo, Types } from 'mongoose';
import { accountStateOf, hasAtLeast } from '@sfl/domain';
import type { Identity } from './identity.schema';

/**
 * A field of a collection that holds the id of a user (S8.22, ADR 0027).
 * `mergeUsers` moves every one of them; `merge-users.coverage.test.ts` walks
 * the schemas of the app and fails on a field missing here.
 *
 * - `value`: one id; `list`: ids in order, without repeats;
 * - `objects`: an array of objects, `path` is `<array>.<key>`, one object per id;
 * - `history`: an array of objects, `path` is `<array>.<key>` or `<array>.<array>.<key>`, every
 *   object kept;
 * - `remove`: the documents of `from` are deleted, not moved;
 * - `mixed`: inside a field of type Object, which the coverage test cannot see.
 */
export interface UserReference {
  model: string;
  path: string;
  id: 'uuid' | 'string';
  shape: 'value' | 'list' | 'objects' | 'history';
  remove?: boolean;
  mixed?: boolean;
  /** With these fields the id is a unique key: of two records of one key the newer stays. */
  uniqueWith?: readonly string[];
}

export const USER_REFERENCES: readonly UserReference[] = [
  { model: 'User', path: 'blockedBy', id: 'string', shape: 'value' },
  { model: 'Player', path: 'user', id: 'uuid', shape: 'value' },
  {
    model: 'Session',
    path: 'userId',
    id: 'string',
    shape: 'value',
    remove: true,
  },
  { model: 'Audit', path: 'userId', id: 'string', shape: 'value' },
  { model: 'Comment', path: 'authorId', id: 'string', shape: 'value' },
  { model: 'PlayerClaim', path: 'userId', id: 'string', shape: 'value' },
  { model: 'PlayerClaim', path: 'decidedBy', id: 'string', shape: 'value' },
  { model: 'Comment', path: 'review.by', id: 'string', shape: 'history' },
  // The notifications (S10.159): whose, one for a kind and a game, and who did it
  {
    model: 'Notification',
    path: 'accountId',
    id: 'string',
    shape: 'value',
    uniqueWith: ['gameId', 'kind'],
  },
  { model: 'Notification', path: 'by', id: 'string', shape: 'value' },
  // The closing of a season (S10.140): who closed it, did its tasks, and its journal
  { model: 'SeasonClosing', path: 'closedBy', id: 'string', shape: 'value' },
  {
    model: 'SeasonClosing',
    path: 'records.by',
    id: 'string',
    shape: 'history',
  },
  { model: 'SeasonClosing', path: 'log.by', id: 'string', shape: 'history' },
  { model: 'Invitation', path: 'createdBy', id: 'string', shape: 'value' },
  { model: 'Game', path: 'createdBy', id: 'string', shape: 'value' },
  { model: 'Game', path: 'editors', id: 'string', shape: 'list' },
  // The fans of a game (S10.141)
  { model: 'Game', path: 'fanIds', id: 'string', shape: 'list' },
  // The invited players of a friendly game (S10.229): two rows of one person stay two rows
  { model: 'Game', path: 'invited.userId', id: 'string', shape: 'history' },
  // Who wrote the story of the game (S10.132)
  { model: 'Game', path: 'storyAuthorId', id: 'string', shape: 'value' },
  {
    model: 'Game',
    path: 'confirmations.accountId',
    id: 'string',
    shape: 'objects',
  },
  // The versions (S10.158): who made each, and who voted for which last
  { model: 'Game', path: 'history.by', id: 'string', shape: 'history' },
  {
    model: 'Game',
    path: 'historyVotes.accountId',
    id: 'string',
    shape: 'objects',
  },
  { model: 'Game', path: 'returnedBy', id: 'string', shape: 'value' },
  // The to-do list (S10.99): who added an item and who closed it; every item is kept
  { model: 'Game', path: 'todos.createdBy', id: 'string', shape: 'history' },
  { model: 'Game', path: 'todos.doneBy', id: 'string', shape: 'history' },
  {
    model: 'Game',
    path: 'todos.replies.createdBy',
    id: 'string',
    shape: 'history',
  },
  {
    model: 'Game',
    path: 'lock.accountId',
    id: 'string',
    shape: 'value',
    mixed: true,
  },
  {
    model: 'Game',
    path: 'revoked.accountId',
    id: 'string',
    shape: 'value',
    mixed: true,
  },
];

/** The fields of a user that `into` takes from `from` when its own are empty. */
const FILLED_FIELDS = [
  'name',
  'surname',
  'avatar',
  'nickname',
  'birthDate',
  'country',
  'email',
] as const;

/** A user as stored: what the merge reads and writes, the rest as it is. */
interface StoredUser {
  _id: Types.UUID;
  identities?: Identity[];
  roles?: Types.ObjectId[];
  blockedAt?: Date;
  archivedAt?: Date;
  deceasedAt?: Date;
  [field: string]: unknown;
}

export interface MergeResult {
  into: string;
  /** False when `from` was already gone: only leftover references were moved. */
  merged: boolean;
  /** Documents changed per `<model>.<path>`. */
  changed: Record<string, number>;
}

const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === '';

/** Replaces `from` by `into` in an array, keeping the first of repeats. */
const replaceInList = (
  field: string,
  from: string,
  into: string,
  key?: string,
) => {
  const item = key ? `$$e.${key}` : '$$e';
  const replaced = key ? { $mergeObjects: ['$$e', { [key]: into }] } : into;
  const seen = key ? `$$value.${key}` : '$$value';
  const current = key ? `$$this.${key}` : '$$this';
  return [
    {
      $set: {
        [field]: {
          $reduce: {
            input: {
              $map: {
                input: `$${field}`,
                as: 'e',
                in: { $cond: [{ $eq: [item, from] }, replaced, '$$e'] },
              },
            },
            initialValue: [],
            in: {
              $cond: [
                { $in: [current, seen] },
                '$$value',
                { $concatArrays: ['$$value', ['$$this']] },
              ],
            },
          },
        },
      },
    },
  ];
};

/** Of two records of one key the older goes: the unique index would refuse the move. */
async function dropTwins(
  connection: Connection,
  session: ClientSession,
  ref: UserReference,
  from: string,
  into: string,
) {
  const { collection } = connection.model(ref.model);
  const twins = await collection
    .aggregate<{ ids: Types.ObjectId[] }>(
      [
        { $match: { [ref.path]: { $in: [from, into] } } },
        { $sort: { at: -1, _id: -1 } },
        {
          $group: {
            _id: ref.uniqueWith!.map(field => `$${field}`),
            ids: { $push: '$_id' },
          },
        },
        { $match: { 'ids.1': { $exists: true } } },
      ],
      { session },
    )
    .toArray();
  if (!twins.length) return;
  const older = twins.flatMap(({ ids }) => ids.slice(1));
  await collection.deleteMany({ _id: { $in: older } }, { session });
}

async function moveReference(
  connection: Connection,
  session: ClientSession,
  ref: UserReference,
  from: string,
  into: string,
): Promise<number> {
  const collection = connection.model(ref.model).collection;
  const fromId = ref.id === 'uuid' ? new Types.UUID(from) : from;
  const intoId = ref.id === 'uuid' ? new Types.UUID(into) : into;
  const filter = { [ref.path]: fromId };

  if (ref.uniqueWith) await dropTwins(connection, session, ref, from, into);
  if (ref.remove) {
    return (await collection.deleteMany(filter, { session })).deletedCount;
  }
  if (ref.shape === 'value') {
    const res = await collection.updateMany(
      filter,
      { $set: { [ref.path]: intoId } },
      { session },
    );
    return res.modifiedCount;
  }
  if (ref.shape === 'history') {
    // Each array on the way has its filter: an item without the inner array is left alone
    const parts = ref.path.split('.');
    const arrays = parts.slice(0, -1);
    const target = [
      ...arrays.map((name, i) => `${name}.$[at${i}]`),
      parts.at(-1),
    ].join('.');
    const res = await collection.updateMany(
      filter,
      { $set: { [target]: into } },
      {
        session,
        arrayFilters: arrays.map((_, i) => ({
          [[`at${i}`, ...parts.slice(i + 1)].join('.')]: from,
        })),
      },
    );
    return res.modifiedCount;
  }
  const [field, key] =
    ref.shape === 'objects' ? ref.path.split('.') : [ref.path, undefined];
  const res = await collection.updateMany(
    filter,
    replaceInList(field, from, into, key),
    { session },
  );
  return res.modifiedCount;
}

/**
 * Makes one user of two (S8.22, ADR 0027): every reference to `from` goes to
 * `into`, `into` keeps its own fields and takes only the empty ones from
 * `from`, accounts of services are joined, the sessions of both end and `from`
 * is deleted. The roles of `into` stay as they are: a merge gives no rights
 * (S13.1). One transaction: all of it or nothing.
 *
 * Refused without a change: two accounts of one service, two players, a blocked, archived or
 * deceased `from` (the state would be lost), an archived or deceased `into` (S8.32), a role of `from` above USER.
 * A repeat after `from` is gone moves the references left, if any.
 */
export async function mergeUsers(
  connection: Connection,
  from: string,
  into: string,
): Promise<MergeResult> {
  if (from === into) {
    throw new BadRequestException('A user cannot be merged into itself');
  }
  const users = connection.model('User')
    .collection as unknown as mongo.Collection<StoredUser>;
  const session = await connection.startSession();
  try {
    let result: MergeResult;
    await session.withTransaction(async () => {
      // One by one: the operations of a transaction may not run in parallel
      const source = await users.findOne(
        { _id: new Types.UUID(from) },
        { session },
      );
      const target = await users.findOne(
        { _id: new Types.UUID(into) },
        { session },
      );
      if (!target) throw new NotFoundException('The user to keep is not found');

      if (source) {
        const state = accountStateOf(source);
        if (state !== 'active') {
          throw new ConflictException(`The account to merge is ${state}`);
        }
        const kept = accountStateOf(target);
        if (kept === 'archived' || kept === 'deceased') {
          throw new ConflictException(`The account to keep is ${kept}`);
        }
        const roles = await connection
          .model('Role')
          .collection.find({ _id: { $in: source.roles ?? [] } }, { session })
          .toArray();
        const names = roles.map(role => String(role.name));
        if (hasAtLeast(names, 'MODERATOR')) {
          throw new ConflictException(
            'The account to merge has a role above USER: lower it first',
          );
        }
        const providers = new Set(
          (target.identities ?? []).map(
            (i: { provider: string }) => i.provider,
          ),
        );
        const clash = (source.identities ?? []).find(
          (i: { provider: string }) => providers.has(i.provider),
        );
        if (clash) {
          throw new ConflictException(
            `Both users have a ${clash.provider} account`,
          );
        }
        const players = connection.model('Player').collection;
        const linked = await players.countDocuments(
          { user: { $in: [new Types.UUID(from), new Types.UUID(into)] } },
          { session },
        );
        if (linked > 1) {
          throw new ConflictException('Both users have a player');
        }
      }

      const changed: Record<string, number> = {};
      for (const ref of USER_REFERENCES) {
        changed[`${ref.model}.${ref.path}`] = await moveReference(
          connection,
          session,
          ref,
          from,
          into,
        );
      }

      if (source) {
        // First the source goes: its email is unique, `into` may take it
        await users.deleteOne({ _id: source._id }, { session });
        const filled = Object.fromEntries(
          FILLED_FIELDS.filter(
            f => isEmpty(target[f]) && !isEmpty(source[f]),
          ).map(f => [f, source[f]]),
        );
        // The choice goes with its date (S10.180)
        if (filled.birthDate && source.birthdayVisibility) {
          filled.birthdayVisibility = source.birthdayVisibility;
        }
        // Hidden by either of the two stays hidden (S10.168, S10.218, S10.234)
        if (
          source.birthdayVisibility === 'hidden' ||
          target.birthdayVisibility === 'hidden'
        ) {
          filled.birthdayVisibility = 'hidden';
        }
        if (source.surnameHidden) filled.surnameHidden = true;
        if (source.nicknameHidden) filled.nicknameHidden = true;
        await connection
          .model('User')
          .updateOne(
            { _id: target._id },
            {
              ...(Object.keys(filled).length ? { $set: filled } : {}),
              $push: { identities: { $each: source.identities ?? [] } },
              $inc: { tokenVersion: 1 },
            },
            { session },
          )
          .exec();
      }
      result = { into, merged: Boolean(source), changed };
    });
    return result;
  } finally {
    await session.endSession();
  }
}
