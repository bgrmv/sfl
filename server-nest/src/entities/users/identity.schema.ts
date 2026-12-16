import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** The services a person can sign in with. Google now; others join the list (ADR 0026). */
export const IDENTITY_PROVIDERS = ['google'] as const;
export type IdentityProvider = (typeof IDENTITY_PROVIDERS)[number];

/**
 * An account of an outside service linked to a user (S8.19). `provider` and
 * `sub` find the user at a sign-in; the rest is what the service said about the
 * person at the last sign-in: read-only, it never overwrites the user's own
 * name or picture, which the user and an admin edit (the two are shown side by side).
 */
@Schema({ _id: false, versionKey: false })
export class Identity {
  @Prop({ type: String, enum: IDENTITY_PROVIDERS, required: true })
  provider: IdentityProvider;

  /** The id of the account at the service. Never shown, not even to an admin. */
  @Prop({ type: String, required: true })
  sub: string;

  @Prop({ type: String, lowercase: true, trim: true })
  email?: string;

  @Prop({ type: String })
  name?: string;

  @Prop({ type: String })
  givenName?: string;

  @Prop({ type: String })
  familyName?: string;

  /** The address of the picture at the service; the league does not copy it. */
  @Prop({ type: String })
  picture?: string;

  @Prop({ type: Date, required: true })
  linkedAt: Date;

  @Prop({ type: Date })
  lastSignInAt?: Date;
}

export const IdentitySchema = SchemaFactory.createForClass(Identity);

/** What a service tells about a person at a sign-in. */
export interface ProviderProfile {
  provider: IdentityProvider;
  sub: string;
  email: string;
  name?: string;
  givenName?: string;
  familyName?: string;
  picture?: string;
}

/** The query of the user that owns an account of a service. */
export const byIdentity = (provider: IdentityProvider, sub: string) => ({
  identities: { $elemMatch: { provider, sub } },
});

/** The stored form of what the service said; `linkedAt` only for a new link. */
export function identityOf(profile: ProviderProfile, now = new Date()) {
  return {
    provider: profile.provider,
    sub: profile.sub,
    email: profile.email.trim().toLowerCase(),
    name: profile.name,
    givenName: profile.givenName,
    familyName: profile.familyName,
    picture: profile.picture,
    linkedAt: now,
    lastSignInAt: now,
  };
}
