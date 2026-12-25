import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { NOTIFICATION_KINDS, type NotificationKind } from '@sfl/schemas';
import { Types } from 'mongoose';

/** A read notification is kept this long; an unread one stays (S10.159). */
export const NOTIFICATION_KEPT_DAYS = 90;

/**
 * A notification of one person (GLOSSARY: Уведомление, S10.159): one for the person, the kind and
 * the game, a new event moves it up. Ids only: the names are made for the answer, the texts stay
 * in the game.
 */
@Schema({ versionKey: false, collection: 'notifications' })
export class Notification {
  /** Whose it is. */
  @Prop({ type: String, required: true })
  accountId: string;

  @Prop({ type: String, enum: NOTIFICATION_KINDS, required: true })
  kind: NotificationKind;

  @Prop({ type: Types.ObjectId, ref: 'Game', required: true })
  gameId: Types.ObjectId;

  /** The account that did it last. */
  @Prop({ type: String, required: true })
  by: string;

  /** How many events since it was read last. */
  @Prop({ type: Number, required: true })
  count: number;

  /** The last event. */
  @Prop({ type: Date, required: true })
  at: Date;

  @Prop({ type: Date, default: null })
  readAt: Date | null;

  /** The version of the game the change belongs to: its autosaves are one event. */
  @Prop({ type: String })
  sitting?: string;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);

// The collapse; the game first, so what waits about a game is closed by the same index
NotificationSchema.index(
  { gameId: 1, kind: 1, accountId: 1 },
  { unique: true },
);
// The list of All and of a folder, sorted by the index
NotificationSchema.index({ accountId: 1, at: -1, _id: -1 });
NotificationSchema.index({ accountId: 1, kind: 1, at: -1, _id: -1 });
// The counts, from the index alone
NotificationSchema.index({ accountId: 1, readAt: 1, kind: 1 });
NotificationSchema.index(
  { readAt: 1 },
  { expireAfterSeconds: NOTIFICATION_KEPT_DAYS * 24 * 3600 },
);
