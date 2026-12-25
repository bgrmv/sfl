import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { maySignIn } from '@sfl/domain';
import { createHash, randomBytes } from 'node:crypto';
import { Model } from 'mongoose';
import { Player } from '../players/players.schema';
import { TransactionService } from '../statistics/transaction.service';
import { User } from '../users';
import { UsersService } from '../users/users.service';
import {
  byIdentity,
  identityOf,
  type IdentityProvider,
} from '../users/identity.schema';
import { OAUTH_STATE_TTL_MS } from './auth.constants';
import { AuthService } from './auth.service';
import { GoogleOidcService, GoogleProfile } from './google-oidc.service';
import { InvitationsService } from './invitations.service';
import { OAuthState } from './oauth-state.schema';
import { RegistrationService } from './registration.service';

const random = () => randomBytes(32).toString('base64url');
const sha256 = (value: string, encoding: 'hex' | 'base64url' = 'hex') =>
  createHash('sha256').update(value).digest(encoding);

/** Why a callback ended without a session. Logged with ids, never with the email or `sub` of Google (S8.4). */
class Refusal extends Error {}

/** An account nobody knows while registration is open (S8.20): the form comes next. */
class NeedsRegistration extends Error {}

/** How a callback ends: a session, the registration form, or a refusal (null). */
export type GoogleOutcome =
  | { kind: 'session'; accessToken: string; refreshToken: string }
  | { kind: 'register'; token: string };

/**
 * Sign-in with Google by redirect and the link of an account to a player
 * (S8.13, ADR 0021, ADR 0026). Nobody is created here: an account is let in
 * when it is already linked, when an admin set its email on a user (S8.19), or
 * when a live invitation links it to its player now. Any other account goes to
 * the registration form when registration is open (S8.20), else it is refused.
 */
@Injectable()
export class GoogleAuthService {
  private readonly logger = new Logger(GoogleAuthService.name);

  constructor(
    @InjectModel(OAuthState.name) private states: Model<OAuthState>,
    @InjectModel(User.name) private users: Model<User>,
    @InjectModel(Player.name) private players: Model<Player>,
    private oidc: GoogleOidcService,
    private invitations: InvitationsService,
    private auth: AuthService,
    private transactions: TransactionService,
    private registrations: RegistrationService,
    private accounts: UsersService,
  ) {}

  /** The Google page to send the browser to, and the `state` for its cookie. */
  async start(token?: string) {
    if (!this.oidc.isConfigured()) throw new ServiceUnavailableException();

    let invitationId: string | undefined;
    if (token) {
      const invitation = await this.invitations.findActive(token);
      if (!invitation) throw new NotFoundException();
      invitationId = String(invitation._id);
    }

    const state = random();
    const nonce = random();
    const codeVerifier = random();
    await this.states.create({
      _id: sha256(state),
      nonce,
      codeVerifier,
      invitationId,
      expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS),
    });

    return {
      state,
      url: this.oidc.authorizationUrl({
        state,
        nonce,
        challenge: sha256(codeVerifier, 'base64url'),
      }),
    };
  }

  /**
   * The return from Google. The session tokens on success, null on any refusal:
   * the person sees the same page whatever the reason was.
   */
  async finish(q: {
    code?: string;
    state?: string;
    error?: string;
    cookieState?: string;
  }): Promise<GoogleOutcome | null> {
    let profile: GoogleProfile | undefined;
    try {
      if (!q.state || !q.cookieState || q.state !== q.cookieState) {
        throw new Refusal('state does not match the browser');
      }
      // Read and deleted at once: the same answer cannot be used twice
      const saved = await this.states
        .findOneAndDelete({
          _id: sha256(q.state),
          expiresAt: { $gt: new Date() },
        })
        .lean()
        .exec();
      if (!saved) throw new Refusal('unknown or spent state');
      if (q.error || !q.code) throw new Refusal('Google returned an error');

      profile = await this.oidc.verifyIdToken(
        await this.oidc.exchangeCode(q.code, saved.codeVerifier),
        saved.nonce,
      );
      const user = await this.userToSignIn(profile, saved.invitationId);
      await this.refreshIdentity(profile);

      return {
        kind: 'session',
        ...(await this.auth.startSession(String(user._id))),
      };
    } catch (error) {
      if (error instanceof NeedsRegistration && profile) {
        return {
          kind: 'register',
          token: await this.registrations.begin(profile),
        };
      }
      const reason = error instanceof Refusal ? error.message : String(error);
      this.logger.warn(`Google sign-in refused: ${reason}`);
      return null;
    }
  }

  private async userToSignIn(
    profile: GoogleProfile,
    invitationId?: string,
  ): Promise<Pick<User, '_id'>> {
    const owner = await this.users
      .findOne(byIdentity(profile.provider, profile.sub))
      .exec();
    const invitation = invitationId
      ? await this.invitations.findActiveById(invitationId)
      : null;
    if (invitationId && !invitation) throw new Refusal('the link is not live');

    if (!invitation) {
      if (owner) return owner;
      const linked = await this.linkByEmail(profile);
      if (linked) return linked;
      // An address an admin set for someone else is never taken by a registration
      if (
        this.registrations.isOpen() &&
        !(await this.users.exists({ email: emailOf(profile) }).exec())
      ) {
        throw new NeedsRegistration();
      }
      throw new Refusal('an account that is not linked, no link');
    }

    const player = await this.players.findById(invitation.playerId).exec();
    if (!player) throw new Refusal('the player of the link is gone');
    const playerUser = await this.users.findById(player.user).exec();
    if (!playerUser) throw new Refusal('the user of the player is gone');
    // Before the link is spent and an account of Google is attached (S8.32)
    if (!maySignIn(playerUser)) {
      throw new Refusal('the account of the player is closed');
    }

    if (owner) {
      // The account is already someone's: only its own player may use a link
      if (String(owner._id) !== String(playerUser._id)) {
        throw new Refusal('the account is linked to another player');
      }
      await this.invitations.markUsed(invitation._id);
      return owner;
    }
    if (hasProvider(playerUser, profile.provider)) {
      throw new Refusal('the player has another account linked');
    }
    if (
      !(await this.accounts.mayConnectByLink(
        String(playerUser._id),
        invitation.createdBy,
      ))
    ) {
      throw new Refusal('a role above USER needs a link of an admin');
    }
    // The address belongs to another person: an admin wrote it there (S8.19)
    if (
      await this.users
        .exists({ email: emailOf(profile), _id: { $ne: playerUser._id } })
        .exec()
    ) {
      throw new Refusal('the email is set for another user');
    }

    // The link is spent and the account is attached together, or neither happens
    await this.transactions.run(async session => {
      if (!(await this.invitations.markUsed(invitation._id, session))) {
        throw new Refusal('the link was spent in the meantime');
      }
      const linked = await this.users
        .updateOne(
          { _id: playerUser._id, ...withoutProvider(profile.provider) },
          {
            $set: { email: emailOf(profile) },
            $push: { identities: identityOf(profile) },
          },
          { session },
        )
        .exec();
      if (!linked.modifiedCount)
        throw new Refusal('the player was linked in the meantime');
    });
    this.logger.log(
      `Player ${String(player._id)} connected a Google account by link ${String(invitation._id)}`,
    );

    return playerUser;
  }

  /**
   * What the service says now (name, picture, address) replaces what it said
   * before: read-only data of the identity, the user's own fields stay (ADR 0026).
   */
  private async refreshIdentity(profile: GoogleProfile) {
    await this.users
      .updateOne(byIdentity(profile.provider, profile.sub), {
        $set: Object.fromEntries(
          Object.entries(identityOf(profile))
            .filter(([key, value]) => key !== 'linkedAt' && value !== undefined)
            .map(([key, value]) => [`identities.$.${key}`, value]),
        ),
      })
      .exec();
  }

  /**
   * The first sign-in of an address an admin set (S8.19, ADR 0026): the user
   * with this email and no Google account yet takes this one. From then on
   * only the account (`sub`) counts: a later change of the address in Google
   * neither locks the person out nor lets the new owner of the address in.
   */
  private async linkByEmail(profile: GoogleProfile) {
    const linked = await this.users
      .findOneAndUpdate(
        { email: emailOf(profile), ...withoutProvider(profile.provider) },
        { $push: { identities: identityOf(profile) } },
        { returnDocument: 'after' },
      )
      .exec();
    if (!linked) return null;

    this.logger.log(
      `User ${String(linked._id)} connected a Google account by the email set by an admin`,
    );
    return linked;
  }
}

/** A user with no account of this service yet: one account per service and user. */
const withoutProvider = (provider: IdentityProvider) => ({
  'identities.provider': { $ne: provider },
});

const hasProvider = (
  user: { identities?: { provider: string }[] },
  provider: string,
) => (user.identities ?? []).some(i => i.provider === provider);

/** Addresses are stored in lower case: Google keeps the case the person typed. */
const emailOf = (profile: GoogleProfile) => profile.email.trim().toLowerCase();
