import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import {
  asksCheckers,
  EVERYBODY,
  hasAtLeast,
  notificationsOf,
  ROLE_RANK,
  type GameNews,
} from '@sfl/domain';
import {
  EnumGameStatus,
  NOTIFICATION_FOLDERS,
  NOTIFICATION_KIND_FOLDERS,
  NOTIFICATION_KINDS,
  type NotificationCounts,
  type NotificationFolder,
  type NotificationPage,
  type NotificationReadAll,
} from '@sfl/schemas';
import {
  ClientSession,
  Connection,
  Model,
  Types,
  type QueryFilter,
} from 'mongoose';

import { PermissionsService } from '../permissions/permissions.service';
import { Notification } from './notification.schema';
import { refusal } from 'src/shared/utils/refusal';

export const NOTIFICATIONS_LIMIT = 30;
export const NOTIFICATIONS_MAX = 100;

/** Who reads: the account and the roles of the request. */
export interface Reader {
  accountId: string;
  roles: readonly string[];
}

type Filter = QueryFilter<Notification>;

const kindsOf = (folder: NotificationFolder) =>
  NOTIFICATION_KINDS.filter(k => NOTIFICATION_KIND_FOLDERS[k] === folder);

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly model: Model<Notification>,
    // The games, the users and the roles are taken by name: their modules use this one
    @InjectConnection() private readonly connection: Connection,
    private readonly permissions: PermissionsService,
  ) {}

  /**
   * Writes what the event tells and ends what waits no more, in the transaction of the event.
   * Called after the game itself is written: two events of one game then conflict on the game
   * and run one after the other. `sitting` names the version of a change: its autosaves move the
   * line up, but neither count nor make it unread.
   */
  async tell(
    gameId: string,
    news: GameNews,
    session: ClientSession,
    sitting?: string,
  ): Promise<void> {
    const checkers = asksCheckers(news) ? await this.checkers(session) : [];
    const { send, close } = notificationsOf(news, checkers);
    const game = new Types.ObjectId(gameId);

    if (close) {
      await this.model
        .deleteMany(
          {
            gameId: game,
            kind: { $in: kindsOf('waiting') },
            ...(close.who === EVERYBODY ? {} : { accountId: close.who }),
          },
          { session },
        )
        .exec();
    }
    if (!send.length) return;

    const fresh = sitting ? { $ne: ['$sitting', sitting] } : true;
    const unread = { $eq: [{ $ifNull: ['$readAt', null] }, null] };
    await this.model.collection.bulkWrite(
      send.map(({ to, kind }) => ({
        updateOne: {
          filter: { gameId: game, kind, accountId: to },
          update: [
            {
              $set: {
                by: { $literal: news.actor },
                at: new Date(),
                count: {
                  $cond: [
                    fresh,
                    {
                      $cond: [
                        unread,
                        { $add: [{ $ifNull: ['$count', 0] }, 1] },
                        1,
                      ],
                    },
                    '$count',
                  ],
                },
                readAt: { $cond: [fresh, null, '$readAt'] },
                ...(sitting ? { sitting: { $literal: sitting } } : {}),
              },
            },
          ],
          upsert: true,
        },
      })),
      { session },
    );
  }

  /** The accounts that may confirm games now. */
  private async checkers(session: ClientSession): Promise<string[]> {
    const min = await this.permissions.threshold('games.confirm');
    const roles = await this.connection
      .model('Role')
      .find({
        name: { $in: Object.keys(ROLE_RANK).filter(r => hasAtLeast([r], min)) },
      })
      .select('_id')
      .session(session)
      .lean<{ _id: Types.ObjectId }[]>()
      .exec();
    const users = await this.connection
      .model('User')
      .find({
        roles: { $in: roles.map(r => r._id) },
        blockedAt: null,
        archivedAt: null,
        deceasedAt: null,
      })
      .select('_id')
      .session(session)
      .lean<{ _id: unknown }[]>()
      .exec();
    return users.map(u => String(u._id));
  }

  /**
   * What the person may see. Without the rights to games the drafts are closed to him, so of the
   * old notifications only the publications of games published now are left.
   */
  private async visible({ accountId, roles }: Reader): Promise<Filter> {
    if (
      (await this.permissions.allows(roles, 'games.confirm')) ||
      (await this.permissions.allows(roles, 'games.edit'))
    ) {
      return { accountId };
    }
    const own = { accountId, kind: 'published' as const };
    const games = await this.model.distinct('gameId', own).exec();
    if (!games.length) return { ...own, gameId: { $in: [] } };
    const published = await this.connection
      .model('Game')
      .find({
        _id: { $in: games },
        status: EnumGameStatus.Published,
        deletedAt: null,
      })
      .select('_id')
      .lean<{ _id: Types.ObjectId }[]>()
      .exec();
    return { ...own, gameId: { $in: published.map(g => g._id) } };
  }

  async list(
    reader: Reader,
    query: { folder?: NotificationFolder; limit?: number; before?: string },
  ): Promise<NotificationPage> {
    const limit = query.limit ?? NOTIFICATIONS_LIMIT;
    // `$and`: the filters of the folder and of the rights are both on the kind
    const and: Filter[] = [await this.visible(reader)];
    if (query.folder) and.push({ kind: { $in: kindsOf(query.folder) } });
    if (query.before !== undefined) and.push(this.after(query.before));
    const found = await this.model
      .find({ $and: and })
      .sort({ at: -1, _id: -1 })
      .limit(limit + 1)
      .lean()
      .exec();
    const rows = found.slice(0, limit);
    const last = rows.at(-1);

    const [games, names] = await Promise.all([
      this.connection
        .model('Game')
        .find({ _id: { $in: rows.map(n => n.gameId) }, deletedAt: null })
        .select('number season')
        .lean<{ _id: Types.ObjectId; number: number; season: number }[]>()
        .exec(),
      this.namesOf(rows.map(n => n.by)),
    ]);
    const gameOf = new Map(games.map(g => [String(g._id), g]));
    return {
      items: rows.flatMap(n => {
        const game = gameOf.get(String(n.gameId));
        // Nothing to open
        if (!game) return [];
        return [
          {
            id: String(n._id),
            kind: n.kind,
            game: {
              id: String(game._id),
              number: game.number,
              season: game.season,
            },
            by: names.get(n.by) || 'Someone',
            count: n.count,
            at: n.at.toISOString(),
            read: !!n.readAt,
          },
        ];
      }),
      next:
        found.length > limit && last
          ? `${last.at.getTime()}_${String(last._id)}`
          : null,
    };
  }

  /** The rows below the cursor: a time in milliseconds and the id of the last row shown. */
  private after(cursor: string): Filter {
    const [, time, id] = /^(\d{1,15})_([0-9a-f]{24})$/.exec(cursor) ?? [];
    if (!id) throw new BadRequestException('before is the `next` of a portion');
    const at = new Date(Number(time));
    return {
      $or: [{ at: { $lt: at } }, { at, _id: { $lt: new Types.ObjectId(id) } }],
    };
  }

  /** The names are made for the answer: a renamed person is shown by the new name. */
  private async namesOf(accounts: string[]) {
    const people = await this.connection
      .model('User')
      .find({
        _id: {
          $in: [...new Set(accounts)]
            .filter(id => Types.UUID.isValid(id))
            .map(id => new Types.UUID(id)),
        },
      })
      .select('name')
      .lean<{ _id: unknown; name?: string }[]>()
      .exec();
    return new Map(people.map(p => [String(p._id), p.name]));
  }

  async counts(reader: Reader): Promise<NotificationCounts> {
    const groups = await this.model
      .aggregate<{ _id: keyof typeof NOTIFICATION_KIND_FOLDERS; n: number }>([
        { $match: { ...(await this.visible(reader)), readAt: null } },
        { $group: { _id: '$kind', n: { $sum: 1 } } },
      ])
      .exec();
    const folders = Object.fromEntries(
      NOTIFICATION_FOLDERS.map(f => [f, 0]),
    ) as NotificationCounts['folders'];
    for (const { _id, n } of groups)
      folders[NOTIFICATION_KIND_FOLDERS[_id]] += n;
    return {
      total: Object.values(folders).reduce((sum, n) => sum + n, 0),
      folders,
    };
  }

  /** The own notification was opened; one of another person does not exist: 404. */
  async read(reader: Reader, id: string): Promise<NotificationCounts> {
    const own: Filter = {
      $and: [await this.visible(reader), { _id: new Types.ObjectId(id) }],
    };
    if (!(await this.model.exists(own))) {
      throw new NotFoundException(refusal('NOTIFICATION_NOT_FOUND'));
    }
    // Read once: the days before it goes away are counted from the first time
    await this.model
      .updateOne(
        { $and: [own, { readAt: null }] },
        { $set: { readAt: new Date() } },
      )
      .exec();
    return await this.counts(reader);
  }

  async readAll(
    reader: Reader,
    { folder, until }: NotificationReadAll,
  ): Promise<NotificationCounts> {
    const and: Filter[] = [await this.visible(reader), { readAt: null }];
    if (folder) and.push({ kind: { $in: kindsOf(folder) } });
    if (until) and.push({ at: { $lte: new Date(until) } });
    await this.model
      .updateMany({ $and: and }, { $set: { readAt: new Date() } })
      .exec();
    return await this.counts(reader);
  }
}
