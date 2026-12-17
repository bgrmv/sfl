import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { RegistrationInput, RegistrationStatus } from '@sfl/schemas';
import { createHash, randomBytes } from 'node:crypto';
import { Model } from 'mongoose';
import { EnumRole } from '../roles/constants';
import { Role } from '../roles';
import { User } from '../users';
import { byIdentity, identityOf } from '../users/identity.schema';
import { REGISTRATION_TTL_MS } from './auth.constants';
import { AuthService } from './auth.service';
import type { GoogleProfile } from './google-oidc.service';
import { Registration } from './registration.schema';

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

/**
 * Open registration (S8.20, ADR 0027): a Google account nobody knows gets a
 * short-lived record, the person fills name and surname and agrees to the
 * privacy policy, and a USER without a player is made. Off unless
 * `REGISTRATION_OPEN` is set.
 */
@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name);

  constructor(
    private config: ConfigService,
    @InjectModel(Registration.name) private records: Model<Registration>,
    @InjectModel(User.name) private users: Model<User>,
    @InjectModel(Role.name) private roles: Model<Role>,
    private auth: AuthService,
  ) {}

  isOpen(): boolean {
    return this.config.get<boolean>('REGISTRATION_OPEN') === true;
  }

  /** The token for the cookie of the browser; the database keeps its hash. */
  async begin(profile: GoogleProfile): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.records.create({
      _id: sha256(token),
      identity: identityOf(profile),
      expiresAt: new Date(Date.now() + REGISTRATION_TTL_MS),
    });
    return token;
  }

  async status(token?: string): Promise<RegistrationStatus> {
    const open = this.isOpen();
    const record = open && token ? await this.live(token) : null;
    if (!record) return { open, pending: null };
    const { email, picture, givenName, familyName } = record.identity;
    return {
      open,
      pending: {
        email: email ?? '',
        ...(picture ? { picture } : {}),
        suggested: {
          ...(givenName ? { name: givenName } : {}),
          ...(familyName ? { surname: familyName } : {}),
        },
      },
    };
  }

  /**
   * The form: the record is spent and the user made, then a session. An
   * account that got in another way meanwhile just signs in.
   */
  async complete(token: string | undefined, input: RegistrationInput) {
    if (!this.isOpen() || !token) throw new NotFoundException();
    const record = await this.records
      .findOneAndDelete({ _id: sha256(token), expiresAt: { $gt: new Date() } })
      .lean()
      .exec();
    if (!record) throw new NotFoundException();

    const { provider, sub } = record.identity;
    const known = await this.users
      .findOne(byIdentity(provider as 'google', sub), '_id')
      .exec();
    if (known) return this.auth.startSession(String(known._id));

    const role = await this.roles.findOne({ name: EnumRole.User }).exec();
    if (!role) throw new NotFoundException('The role USER is not found');
    const now = new Date();
    // A taken address is a MongoDB error 11000: the exception filter makes it 409
    const user = await this.users.create({
      name: input.name,
      surname: input.surname,
      email: record.identity.email,
      identities: [{ ...record.identity, linkedAt: now, lastSignInAt: now }],
      roles: [role._id],
      selfRegisteredAt: now,
      privacyConsentAt: now,
    } as unknown as User);
    this.logger.log(`User ${String(user._id)} registered with Google`);
    return this.auth.startSession(String(user._id));
  }

  /** A record that is still valid, without spending it. */
  private live(token: string) {
    return this.records
      .findOne({ _id: sha256(token), expiresAt: { $gt: new Date() } })
      .lean()
      .exec();
  }
}
