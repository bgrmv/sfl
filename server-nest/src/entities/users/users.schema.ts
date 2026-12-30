import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { ObjectId } from 'src/constants';
import { Role } from '../roles/roles.schema';
import { BIRTHDAY_VISIBILITIES, type BirthdayVisibility } from '@sfl/schemas';
import { Identity, IdentitySchema } from './identity.schema';
import { UserPreferences, UserPreferencesSchema } from './preferences.schema';

export interface IUser {
  id?: string;
  name: string;
  surname: string;
  avatar: string;
  birthDate?: Date | null;
  birthdayVisibility?: BirthdayVisibility | null;
  country?: string | null;
  email?: string | null;
  /** The nickname of the person (S10.90, S10.155). */
  nickname?: string;
  surnameHidden?: boolean;
  nicknameHidden?: boolean;
  preferences?: UserPreferences;
  blockedAt?: Date;
  archivedAt?: Date;
  deceasedAt?: Date;
  roles: (typeof ObjectId)[];
}

const transform = (_doc, ret: Record<string, any>) => {
  ret.id = ret._id;
  delete ret._id;
  // Documents from before S8.19 may still hold a password hash until the migration runs
  delete ret.password;
  delete ret.passwordAlgorithm;
  delete ret.roles;
  delete ret.tokenVersion;
  // The admin sees whether the person has signed in, never with which account
  ret.hasGoogle = (ret.identities ?? []).some(
    (i: { provider: string }) => i.provider === 'google',
  );
  delete ret.identities;
  delete ret.preferences; // of the person alone, told with the session (S10.169)
  delete ret.googleSub; // the field before S8.19, until the migration runs
  delete ret.createdAt;
  delete ret.updatedAt;
  // Told only by `GET /me/birthday` and, unless hidden, `GET /players/birthdays` (S10.180)
  delete ret.birthDate;
  delete ret.birthdayVisibility;
  // Stored for the profile, shown to nobody yet (S10.33, S8.4)
  delete ret.country;
  // For admins only, through the list of accounts (S8.21)
  delete ret.blockedAt;
  delete ret.blockedBy;
  delete ret.blockReason;
  // The fact without the date (S8.32); `presentPlayer` decides who gets `archived`
  if (ret.deceasedAt) ret.deceased = true;
  if (ret.archivedAt) ret.archived = true;
  delete ret.deceasedAt;
  delete ret.archivedAt;
  delete ret.lastVisitOn; // only counted, shown to nobody (S9.4)
  return ret;
};

@Schema({
  versionKey: false,
  // Dates are kept for the account's own history; the API does not show them yet (S3.33)
  timestamps: true,
  toObject: {
    transform,
  },
  toJSON: {
    transform,
  },
})
export class User implements IUser {
  @Prop({
    default: () => new Types.UUID(),
    type: Types.UUID,
    required: true,
  })
  _id: string;

  @ApiProperty()
  id: string;

  @ApiProperty()
  @Prop({ type: String })
  name: string;

  @ApiProperty()
  @Prop({ type: String })
  surname: string;

  @ApiProperty()
  @Prop({ type: String })
  avatar: string;

  /**
   * The name the person goes by when no player is linked (S10.90, S8.20):
   * unique among users, case ignored (the index below).
   */
  @Prop({ type: String, trim: true })
  nickname?: string;

  /** The day only, in UTC. Many dates are lost for good, so it is optional (S3.33). */
  @Prop({ type: Date })
  birthDate?: Date | null;

  /**
   * Who is told the birthday (S10.180). `day` comes with the date (S10.234), the person may
   * change it; a date without it is from before S10.234 and is not shown.
   */
  @Prop({ type: String, enum: BIRTHDAY_VISIBILITIES })
  birthdayVisibility?: BirthdayVisibility | null;

  /**
   * The surname is a letter on the site (S10.168): the person asked for it here or through an
   * admin. Absent or `false`: the surname is open.
   */
  @Prop({ type: Boolean })
  surnameHidden?: boolean;

  /** The site does not show the nickname (S10.218), asked for as above. Absent: it is shown. */
  @Prop({ type: Boolean })
  nicknameHidden?: boolean;

  /** ISO 3166-1 alpha-2, e.g. `LV`. */
  @Prop({ type: String, match: /^[A-Z]{2}$/ })
  country?: string | null;

  /**
   * The Google address the person signs in with (S8.19, ADR 0026): set by an
   * admin, or taken from Google when a link connects the account. No password
   * exists: Google is the only way in. Shown to an admin only.
   */
  @ApiProperty({ required: false })
  @Prop({
    type: String,
    unique: true,
    sparse: true,
    lowercase: true,
    trim: true,
    match: /^\S+@\S+\.\S+$/,
  })
  email?: string | null;

  /**
   * The accounts of outside services the person signs in with (S8.19, ADR
   * 0026): Google now, others later. One account belongs to one user only
   * (the unique index below). Never shown as such; the owner reads the names
   * and pictures they hold, an admin sees `hasGoogle`.
   */
  @Prop({ type: [IdentitySchema], default: undefined })
  identities?: Identity[];

  /** How the pages open for the person (S10.169). */
  @Prop({ type: UserPreferencesSchema, default: undefined })
  preferences?: UserPreferences;

  /**
   * Set while an admin keeps the account out (S8.21, ADR 0027): no sign-in,
   * no session, no change in the person's name. `blockedBy` is the admin's id.
   */
  /** The person made the account by registering (S8.20), not an admin. */
  @Prop({ type: Date })
  selfRegisteredAt?: Date;

  /** When the person agreed to the privacy policy at the registration (S8.20). */
  @Prop({ type: Date })
  privacyConsentAt?: Date;

  @Prop({ type: Date })
  blockedAt?: Date;

  @Prop({ type: String })
  blockedBy?: string;

  @Prop({ type: String })
  blockReason?: string;

  /**
   * The states instead of deletion (S8.32), one of the two at a time: no sign-in, the
   * person stays in the games. Archived: out of the lists of choice. Deceased: the ribbon.
   */
  @Prop({ type: Date })
  archivedAt?: Date;

  @Prop({ type: Date })
  deceasedAt?: Date;

  /**
   * The day of the last visit, without the hour (S9.4): only for the number of active people,
   * no page and no answer shows it. Not written while the counting of visits is off.
   */
  @Prop({ type: Date })
  lastVisitOn?: Date;

  /** Raised on a change of roles and when the Google account is detached: every refresh token issued before is void (S8.12). */
  @Prop({ type: Number, default: 0 })
  tokenVersion: number;

  // Assuming you have defined EnumRoleCollection and RoleModel elsewhere
  // Adjust this part based on your actual setup
  @ApiProperty()
  @Prop({
    type: [
      {
        type: ObjectId,
        ref: Role.name,
        required: true,
      },
    ],
    // validate: {
    //   validator: async (array: any[]) => {
    //     const rolesCount = await Role.countDocuments({ _id: { $in: array } });
    //     return (
    //       Array.isArray(array) &&
    //       array.length > 0 &&
    //       array.length === rolesCount
    //     );
    //   },
    //   message: 'At least one role is required.',
    // },
  })
  roles: (typeof ObjectId)[]; // TODO roles;

  // You might need to adjust this if `useRoleModelReference` returns something specific
  // such as a reference to another schema
}

export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.index(
  { nickname: 1 },
  {
    name: 'nickname_unique',
    unique: true,
    partialFilterExpression: { nickname: { $type: 'string' } },
    collation: { locale: 'en', strength: 2 },
  },
);

// One account of a service, one user: unique across the documents, not inside one
UserSchema.index(
  { 'identities.provider': 1, 'identities.sub': 1 },
  {
    name: 'identities_provider_sub',
    unique: true,
    partialFilterExpression: { 'identities.sub': { $exists: true } },
  },
);
