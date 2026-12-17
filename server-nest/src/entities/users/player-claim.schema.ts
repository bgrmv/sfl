import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { PLAYER_CLAIM_STATUSES } from '@sfl/schemas';
import { Types } from 'mongoose';

/**
 * "This is me" (S10.91, ADR 0027): a person asks to be linked to a player. One
 * pending claim per person; the decision keeps who, when and why.
 */
@Schema({ versionKey: false, timestamps: true, collection: 'player_claims' })
export class PlayerClaim {
  /** The person who claims: a user id (UUID as a string). */
  @Prop({ type: String, required: true, index: true })
  userId: string;

  @Prop({ type: Types.ObjectId, ref: 'Player', required: true, index: true })
  playerId: Types.ObjectId;

  @Prop({ type: String })
  message?: string;

  @Prop({
    type: String,
    enum: PLAYER_CLAIM_STATUSES,
    default: 'pending',
    index: true,
  })
  status: string;

  @Prop({ type: String })
  decidedBy?: string;

  @Prop({ type: Date })
  decidedAt?: Date;

  @Prop({ type: String })
  reason?: string;

  createdAt?: Date;
}

export const PlayerClaimSchema = SchemaFactory.createForClass(PlayerClaim);
// One pending claim per person, kept by the database too. The key differs from
// the plain `userId` index, or Mongoose drops this one as a duplicate (S4.4)
PlayerClaimSchema.index(
  { userId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } },
);
