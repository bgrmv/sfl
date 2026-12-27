import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { autoReviewComment } from '@sfl/domain';
import type {
  CommentInQueueDTO,
  CommentInput,
  CommentModeration,
} from '@sfl/schemas';
import { Connection, Model, Types } from 'mongoose';

import { EnumGameStatus, Game, IGame } from '../games/game.schema';
import { User } from '../users/users.schema';
import { Comment } from './comment.schema';
import { playersOf } from '../users/players-of';
import { refusal } from 'src/shared/utils/refusal';
import {
  FORMER_USER,
  PERSON_NAME_FIELDS,
  staffName,
  visitorName,
  type PersonNameFields as Person,
} from '../users/visitor-name';

/** A list of comments is capped: the newest first. */
const LIST_LIMIT = 200;

/** How far back the automatic stage looks for repeats and the rate. */
const RECENT_LIMIT = 20;

export { FORMER_USER };

const uuid = (id: string) => new Types.UUID(id) as unknown as string;

@Injectable()
export class CommentsService {
  constructor(
    @InjectModel(Comment.name) private readonly model: Model<Comment>,
    @InjectModel(Game.name) private readonly games: Model<IGame>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  /** Only a published, not deleted game has comments (S13.7): the public sees no other. */
  private async isOpen(gameId: string) {
    return !!(await this.games.exists({
      _id: gameId,
      status: EnumGameStatus.Published,
      deletedAt: null,
    }));
  }

  async create({ gameId, text }: CommentInput, authorId: string) {
    if (!(await this.isOpen(gameId))) {
      throw new NotFoundException(refusal('GAME_NOT_FOUND'));
    }
    const author = await this.users
      .findById(uuid(authorId), PERSON_NAME_FIELDS)
      .lean<Person>();
    const recent = await this.model
      .find({ authorId }, { text: 1, createdAt: 1 })
      .sort({ createdAt: -1 })
      .limit(RECENT_LIMIT)
      .lean<{ text: string; createdAt: Date }[]>();
    const now = new Date();
    const flags = autoReviewComment({
      text,
      recent: recent.map(r => ({ text: r.text, at: r.createdAt })),
      now,
    });
    // The status is always "pending": nobody publishes by himself
    const created = await this.model.create({
      gameId: new Types.ObjectId(gameId),
      authorId,
      authorName: author ? visitorName(author) : FORMER_USER,
      text,
      stage: 'moderator',
      flags,
      review: [{ stage: 'auto', status: 'pending', at: now, flags }],
    });
    return created.toJSON();
  }

  /** What everybody may read: only the approved ones, oldest first as in a conversation. */
  async findApproved(gameId: string) {
    if (!(await this.isOpen(gameId))) return [];
    const comments = await this.model
      .find({ gameId: new Types.ObjectId(gameId), status: 'approved' })
      .sort({ createdAt: 1 })
      .limit(LIST_LIMIT)
      .exec();
    return this.withNames(comments);
  }

  async queue(): Promise<CommentInQueueDTO[]> {
    const comments = await this.model
      .find({ status: 'pending' })
      .sort({ createdAt: 1 })
      .limit(LIST_LIMIT)
      .exec();
    const named = await this.withNames(comments, staffName);
    return comments.map((comment, i) => ({
      ...named[i],
      ...(comment.authorId ? { authorId: comment.authorId } : {}),
      stage: comment.stage,
      flags: comment.flags,
      review: comment.review.map(step => ({
        stage: step.stage,
        status: step.status,
        at: step.at.toISOString(),
        ...(step.by ? { by: step.by } : {}),
        ...(step.reason ? { reason: step.reason } : {}),
        ...(step.flags?.length ? { flags: step.flags } : {}),
      })),
    })) as CommentInQueueDTO[];
  }

  /** Another person approves (S13.7): the own comment may only be rejected or deleted. */
  async moderate(
    id: string,
    { status, reason }: CommentModeration,
    by: string,
  ) {
    const step = {
      stage: 'moderator',
      status,
      at: new Date(),
      by,
      ...(reason ? { reason } : {}),
    };
    const comment = await this.model
      .findOneAndUpdate(
        {
          _id: id,
          ...(status === 'approved' ? { authorId: { $ne: by } } : {}),
        },
        { $set: { status }, $push: { review: step } },
        { returnDocument: 'after' },
      )
      .exec();
    if (!comment) {
      if (await this.model.exists({ _id: id })) {
        throw new ForbiddenException('Another person approves your comment');
      }
      throw new NotFoundException(refusal('COMMENT_NOT_FOUND'));
    }
    return (await this.withNames([comment], staffName))[0];
  }

  async delete(id: string) {
    const comment = await this.model.findByIdAndDelete(id).exec();
    if (!comment) throw new NotFoundException(refusal('COMMENT_NOT_FOUND'));
    return null;
  }

  /**
   * The name is read from the profile, so a renamed person is shown by the new
   * name; an author whose account is gone is a former user (S10.92). The admin area reads the
   * whole name (`staffName`, S10.95).
   */
  private async withNames(
    comments: InstanceType<typeof this.model>[],
    nameOf = visitorName,
  ) {
    const ids = [
      ...new Set(comments.map(c => c.authorId).filter(Boolean) as string[]),
    ];
    const people = ids.length
      ? await this.users
          .find(
            { _id: { $in: ids.map(uuid) } },
            `${PERSON_NAME_FIELDS} deceasedAt`,
          )
          .lean<(Person & { _id: unknown; deceasedAt?: Date })[]>()
      : [];
    const authors = new Map(people.map(p => [String(p._id), p]));
    const players = await playersOf(this.connection, ids.map(uuid));
    return comments.map(comment => {
      const json = comment.toJSON() as Record<string, any>;
      if (comment.authorId) {
        const author = authors.get(comment.authorId);
        json.name = author ? nameOf(author) : FORMER_USER;
        if (author?.deceasedAt) json.deceased = true;
        // The page takes the hint at the name from the player (S10.95)
        const playerId = players.get(comment.authorId);
        if (author && playerId) json.playerId = playerId;
      }
      return json;
    });
  }
}
