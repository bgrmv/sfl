import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  COMMENT_FLAGS,
  COMMENT_STAGES,
  COMMENT_STATUSES,
  type CommentDTO,
} from '@sfl/schemas';
import { Types } from 'mongoose';

export type IComment = CommentDTO;

/** One step of the check (S10.92): the stage, its verdict, who and why. */
@Schema({ _id: false, versionKey: false })
export class CommentReviewStep {
  @Prop({ type: String, enum: COMMENT_STAGES, required: true })
  stage: string;

  @Prop({ type: String, enum: COMMENT_STATUSES, required: true })
  status: string;

  @Prop({ type: Date, required: true })
  at: Date;

  /** The account of the moderator; none for the automatic stage. */
  @Prop({ type: String })
  by?: string;

  @Prop({ type: String })
  reason?: string;

  @Prop({ type: [String], enum: COMMENT_FLAGS, default: undefined })
  flags?: string[];
}
const CommentReviewStepSchema = SchemaFactory.createForClass(CommentReviewStep);

// The public answer has the name and nothing else about the person (S8.4)
const transform = (_doc: unknown, ret: Record<string, any>) => {
  ret.id = String(ret._id);
  ret.gameId = String(ret.gameId);
  ret.name = ret.authorName;
  ret.createdAt = new Date(ret.createdAt).toISOString();
  delete ret._id;
  delete ret.authorName;
  delete ret.authorId;
  delete ret.stage;
  delete ret.flags;
  delete ret.review;
  delete ret.updatedAt;
  return ret;
};

@Schema({
  versionKey: false,
  timestamps: true,
  toObject: { transform },
  toJSON: { transform },
})
export class Comment {
  @Prop({ type: Types.ObjectId, ref: 'Game', required: true, index: true })
  gameId: Types.ObjectId;

  /**
   * The account of the author (S10.92). Comments written before it, by guests,
   * have none and keep the typed name.
   */
  @Prop({ type: String, ref: 'User', index: true })
  authorId?: string;

  /** The name when the comment was written; shown when the author has no account. */
  @Prop({ type: String, required: true })
  authorName: string;

  @Prop({ type: String, required: true })
  text: string;

  @Prop({
    type: String,
    enum: COMMENT_STATUSES,
    default: 'pending',
    index: true,
  })
  status: string;

  /** Where the comment waits: the moderator once the automatic stage is passed. */
  @Prop({ type: String, enum: COMMENT_STAGES, default: 'moderator' })
  stage: string;

  /** Why the automatic stage marked it. */
  @Prop({ type: [String], enum: COMMENT_FLAGS, default: [] })
  flags: string[];

  @Prop({ type: [CommentReviewStepSchema], default: [] })
  review: CommentReviewStep[];
}

export const CommentSchema = SchemaFactory.createForClass(Comment);
