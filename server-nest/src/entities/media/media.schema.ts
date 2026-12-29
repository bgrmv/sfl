import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { MediaDTO } from '@sfl/schemas';
import { Types } from 'mongoose';

export type IMedia = MediaDTO;

const iso = (date: unknown) =>
  date ? new Date(date as Date).toISOString() : null;

// What is on the disk stays on the server: the API gives `id`, the copies are at /media/:id/file
const transform = (_doc: unknown, ret: Record<string, any>) => ({
  id: String(ret._id),
  kind: ret.kind,
  source: ret.source,
  status: ret.status,
  caption: ret.caption,
  season: ret.season ?? null,
  takenAt: iso(ret.takenAt),
  gameId: ret.gameId ? String(ret.gameId) : null,
  playerIds: (ret.playerIds ?? []).map(String),
  tagIds: (ret.tagIds ?? []).map(String),
  variants: (ret.variants ?? []).map((v: MediaDTO['variants'][number]) => ({
    size: v.size,
    width: v.width,
    height: v.height,
  })),
  videoId: ret.videoId ?? null,
  createdAt: iso(ret.createdAt),
  ...(ret.duration ? { duration: ret.duration } : {}),
  ...(ret.motion ? { motion: true } : {}),
  ...(ret.cover ? { cover: true } : {}),
  ...(ret.place ? { place: ret.place } : {}),
});

@Schema({
  versionKey: false,
  timestamps: true,
  toObject: { transform },
  toJSON: { transform },
})
export class Media {
  @Prop({ type: String, enum: ['photo', 'video'], default: 'photo' })
  kind: 'photo' | 'video';

  @Prop({ type: String, enum: ['upload', 'youtube'], default: 'upload' })
  source: 'upload' | 'youtube';

  /** Hidden: only who keeps the photos sees it (S15.10). */
  @Prop({ type: String, enum: ['published', 'hidden'], default: 'published' })
  status: 'published' | 'hidden';

  /**
   * The original in `MEDIA_DIR`: a random id and the extension. No route gives it: it may hold the
   * place where the photo was taken. The copies are `<the same id>-<size>.webp`. A video is given by
   * `/media/:id/video`: it holds no place, that is checked on the way in.
   */
  @Prop({ type: String, required: true })
  file: string;

  /** SHA-256 of the original, or `youtube:<id>`: the same file is not kept twice. */
  @Prop({ type: String })
  hash?: string;

  /** The original and the copies together, in bytes. */
  @Prop({ type: Number, default: 0 })
  bytes: number;

  @Prop({
    type: [{ _id: false, size: Number, width: Number, height: Number }],
    default: [],
  })
  variants: { size: number; width: number; height: number }[];

  @Prop({ type: String })
  videoId?: string;

  /** The length of an uploaded video in seconds (S15.20). */
  @Prop({ type: Number })
  duration?: number;

  /** `<the id of the file>-motion.webp` is on the disk: some seconds of the video (S15.22). */
  @Prop({ type: Boolean })
  motion?: boolean;

  @Prop({ type: String, default: '' })
  caption: string;

  /** The season (end year): of the game, or told by a person; `null`: the year is unknown. */
  @Prop({ type: Number, default: null })
  season: number | null;

  @Prop({ type: Date, default: null })
  takenAt: Date | null;

  /** When it was taken, or added when that is unknown: the order of the album. */
  @Prop({ type: Date, default: () => new Date() })
  at: Date;

  @Prop({ type: Types.ObjectId, ref: 'Game', default: null })
  gameId: Types.ObjectId | null;

  /** The preview of its game, chosen by a person (S15.21). */
  @Prop({ type: Boolean, default: undefined })
  cover?: boolean;

  /** The number in the album of its game (S15.24); without it a photo goes after those that have it. */
  @Prop({ type: Number, default: undefined })
  place?: number;

  @Prop({ type: [{ type: Types.ObjectId, ref: 'Player' }], default: [] })
  playerIds: Types.ObjectId[];

  /** The tags (S14.2, ADR 0033). */
  @Prop({ type: [Types.ObjectId], default: undefined })
  tagIds?: Types.ObjectId[];
}

export const MediaSchema = SchemaFactory.createForClass(Media);
MediaSchema.index({ at: -1 });
MediaSchema.index({ gameId: 1, at: -1 });
MediaSchema.index({ season: 1, at: -1 });
MediaSchema.index({ playerIds: 1, at: -1 });
MediaSchema.index({ tagIds: 1 }, { sparse: true });
// Two choices at once cannot both stay
MediaSchema.index(
  { gameId: 1 },
  { unique: true, partialFilterExpression: { cover: true }, name: 'one_cover' },
);
MediaSchema.index({ hash: 1 }, { unique: true, sparse: true });
