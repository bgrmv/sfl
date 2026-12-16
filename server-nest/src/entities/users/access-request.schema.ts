import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** How long an undecided request keeps the address of the person (S8.26). */
export const ACCESS_REQUEST_TTL_DAYS = 30;

/**
 * A person without access asked for it from the sign-in page (S8.26). One per
 * address; it leaves the database when the admin decides or after
 * `ACCESS_REQUEST_TTL_DAYS`, so no address of a stranger is kept for long.
 */
@Schema({ versionKey: false, timestamps: true, collection: 'access_requests' })
export class AccessRequest {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true })
  surname: string;

  @Prop({ type: String })
  nickname?: string;

  @Prop({
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  })
  email: string;

  createdAt?: Date;
}

export const AccessRequestSchema = SchemaFactory.createForClass(AccessRequest);
AccessRequestSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: ACCESS_REQUEST_TTL_DAYS * 24 * 60 * 60 },
);
