import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Identity, IdentitySchema } from '../users/identity.schema';

/**
 * A Google account that nobody knows, between Google and the registration form
 * (S8.20, ADR 0027). The browser holds the token in a cookie, the database only
 * its hash; the record is spent by the form or gone after 15 minutes.
 */
@Schema({ versionKey: false, collection: 'registrations' })
export class Registration {
  /** SHA-256 of the token, hex. */
  @Prop({ type: String })
  _id: string;

  /** What Google said: becomes the account of the new user. */
  @Prop({ type: IdentitySchema, required: true })
  identity: Identity;

  @Prop({ type: Date, required: true, index: { expireAfterSeconds: 0 } })
  expiresAt: Date;
}

export const RegistrationSchema = SchemaFactory.createForClass(Registration);
