import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import {
  accountStateOf,
  hasAtLeast,
  leagueDay,
  maySignIn,
  type AccountState,
} from '@sfl/domain';
import { Model, Types } from 'mongoose';
import { FeaturesService } from '../features/features.service';
import { Role } from '../roles';
import { User } from '../users';
import { preferencesOf } from '../users/preferences.schema';
import {
  ACCESS_AUDIENCE,
  JWT_ALGORITHM,
  JWT_ISSUER,
  REFRESH_AUDIENCE,
  REFRESH_GRACE_SECONDS,
  REFRESH_TTL_SECONDS,
  SESSION_MAX_SECONDS,
  STAFF_REFRESH_TTL_SECONDS,
} from './auth.constants';
import { Session } from './session.schema';
import { refusal } from 'src/shared/utils/refusal';

/** The ids of users are UUIDs: a string has to be cast before a query. */
const uuid = (id: string) => new Types.UUID(id) as unknown as string;

/** The moment after which a session is not prolonged (S13.2). */
const sessionEnd = (startedAt: Date) =>
  new Date(startedAt.getTime() + SESSION_MAX_SECONDS * 1000);

/**
 * A day from now for the staff, longer for a player, but never over the end of the
 * session. A change of the roles voids the tokens, so a long one never gets to the staff.
 */
const refreshExpiry = (startedAt: Date, now: Date, roles: string[]) => {
  const ttl = hasAtLeast(roles, 'MODERATOR')
    ? STAFF_REFRESH_TTL_SECONDS
    : REFRESH_TTL_SECONDS;
  return new Date(
    Math.min(now.getTime() + ttl * 1000, sessionEnd(startedAt).getTime()),
  );
};

/** All a token holds: who and with which roles. The rest comes from `GET /auth/whoami`. */
export interface TokenClaims {
  _id: string;
  roles: string[];
  /** `User.tokenVersion` at the time of issue; every token is void when it differs. */
  tv: number;
}

/** What a refresh token adds: the session (`sid`) and the number of the token in it (`jti`). */
export interface RefreshClaims extends TokenClaims {
  sid: string;
  jti: string;
}

interface Account {
  claims: TokenClaims;
  state: AccountState;
  lastVisitOn?: Date;
}

/** The user as the API shows it (`whoami`, `req.user` after a refresh). */
export type SessionUser = Awaited<ReturnType<AuthService['getUser']>>;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  private readonly accessTokenSecret = this.configService.getOrThrow(
    'ACCESS_TOKEN_SECRET',
  );
  private readonly refreshTokenSecret = this.configService.getOrThrow(
    'REFRESH_TOKEN_SECRET',
  );

  constructor(
    @InjectModel(User.name)
    private userModel: Model<User>,
    @InjectModel(Session.name)
    private sessionModel: Model<Session>,
    @InjectModel(Role.name)
    private roleModel: Model<Role>,
    private configService: ConfigService,
    private jwtService: JwtService,
    private features: FeaturesService,
  ) {}

  /**
   * Development only (S8.19): the user to sign in as without Google. The route
   * that calls it exists only in development; here it is the choice of the user:
   * the given one, or the first administrator.
   */
  public async devSignInUser(userId?: string): Promise<string> {
    if (userId) {
      const user = await this.userModel.findById(uuid(userId), '_id').exec();
      if (!user) throw new NotFoundException(refusal('USER_NOT_FOUND'));
      return String(user._id);
    }
    const admin = await this.roleModel.findOne({ name: 'ADMIN' }).lean().exec();
    const user = admin
      ? await this.userModel
          .findOne({ roles: admin._id as never }, '_id')
          .sort({ createdAt: 1, _id: 1 })
          .exec()
      : null;
    if (!user) throw new NotFoundException('No administrator to sign in as');
    return String(user._id);
  }

  /** A new session on this device: the tokens that every way of signing in ends with (S8.12). */
  public async startSession(userId: string) {
    // Every way in ends here: Google, a link, the development sign-in (S8.21)
    const account = await this.accountOf(userId);
    if (!account) throw new NotFoundException(refusal('USER_NOT_FOUND'));
    if (account.state !== 'active') {
      throw new ForbiddenException(
        refusal(
          account.state === 'blocked' ? 'ACCOUNT_BLOCKED' : 'ACCOUNT_CLOSED',
        ),
      );
    }
    const { claims } = account;
    const sid = randomUUID();
    const jti = randomUUID();
    const now = new Date();
    const expiresAt = refreshExpiry(now, now, claims.roles);

    await this.sessionModel.create({
      _id: sid,
      userId: String(userId),
      jti,
      startedAt: now,
      rotatedAt: now,
      expiresAt,
    });
    await this.noteVisit(account);

    return {
      accessToken: await this.generateAccessToken(claims),
      refreshToken: await this.generateRefreshToken(
        { ...claims, sid, jti },
        expiresAt,
      ),
    };
  }

  /** Access token: short-lived (15 minutes), and void at once when the account changes. */
  public async generateAccessToken(claims: TokenClaims) {
    return await this.jwtService.signAsync(claims, {
      expiresIn: '15m',
      secret: this.accessTokenSecret,
      algorithm: JWT_ALGORITHM,
      issuer: JWT_ISSUER,
      audience: ACCESS_AUDIENCE,
    });
  }

  /**
   * Who sends the access token, or null when it opens nothing (S13.2). The
   * signature is not enough: a lowered role, a block and a detached Google
   * account raise `tokenVersion`, and the token is void from the next request.
   * One read by `_id` for every request with a token. As every change of the
   * roles raises the version, the roles in a token that passes are the ones now.
   */
  public async claimsOfAccessToken(
    accessToken: string,
  ): Promise<TokenClaims | null> {
    const claims = await this.verify(
      accessToken,
      this.accessTokenSecret,
      ACCESS_AUDIENCE,
    );
    if (!claims) return null;

    const user = await this.userModel
      .findById(
        uuid(claims._id),
        'tokenVersion blockedAt archivedAt deceasedAt',
      )
      .lean()
      .exec();
    const live =
      user && maySignIn(user) && (user.tokenVersion ?? 0) === claims.tv;
    return live ? claims : null;
  }

  /**
   * Refresh token: lives a day (staff) or 30 (a player), sits in an HttpOnly cookie, changes at every
   * refresh, is void after sign-out and after a change of the roles.
   */
  private async generateRefreshToken(claims: RefreshClaims, expiresAt: Date) {
    return this.jwtService.signAsync(claims, {
      expiresIn: Math.max(
        1,
        Math.round((expiresAt.getTime() - Date.now()) / 1000),
      ),
      secret: this.refreshTokenSecret,
      algorithm: JWT_ALGORITHM,
      issuer: JWT_ISSUER,
      audience: REFRESH_AUDIENCE,
    });
  }

  public async verifyRefreshToken(
    refreshToken: string,
  ): Promise<RefreshClaims | null> {
    return this.verify<RefreshClaims>(
      refreshToken,
      this.refreshTokenSecret,
      REFRESH_AUDIENCE,
    );
  }

  /**
   * A session from a refresh token: the user and the roles come from the
   * database, not from the token, so a role changed an hour ago is already
   * in force. The token is replaced by a new one (`refreshToken` in the answer).
   * Null for an invalid, expired or revoked token, and for a session older than
   * `SESSION_MAX_SECONDS`: a stolen one is not prolonged for ever (S13.2).
   *
   * A token that was already replaced is used again: it is a copy, and the
   * whole session is deleted, for the thief and for the owner alike. Only the
   * previous token, for a minute, gets the current one again, with the same number:
   * two tabs may refresh at once, and the answer with the new cookie may have been
   * lost (a restart of the server, a page reloaded at that moment, S8.37).
   */
  public async refreshSession(refreshToken: string) {
    const claims = await this.verifyRefreshToken(refreshToken);
    if (!claims?.sid || !claims.jti) {
      return null;
    }

    // Read once: the new tokens carry the version that was checked here
    const account = await this.accountOf(claims._id);
    if (
      !account ||
      account.state !== 'active' ||
      account.claims.tv !== claims.tv
    ) {
      return null;
    }

    const session = await this.sessionModel
      .findOne({ _id: claims.sid, userId: claims._id })
      .lean()
      .exec();
    if (!session) return null;

    const now = new Date();
    // No `startedAt`: opened before the limit existed, its age is unknown
    if (!session.startedAt || sessionEnd(session.startedAt) <= now) {
      await this.sessionModel.deleteOne({ _id: claims.sid }).exec();
      return null;
    }

    const newJti = randomUUID();
    const expiresAt = refreshExpiry(
      session.startedAt,
      now,
      account.claims.roles,
    );
    const rotated = await this.sessionModel
      .findOneAndUpdate(
        { _id: claims.sid, userId: claims._id, jti: claims.jti },
        {
          $set: {
            jti: newJti,
            previousJti: claims.jti,
            rotatedAt: now,
            expiresAt,
          },
        },
      )
      .lean()
      .exec();

    const current = rotated
      ? { jti: newJti, expiresAt }
      : await this.replacementOf(claims);
    if (!current) {
      await this.sessionModel.deleteOne({ _id: claims.sid }).exec();
      this.logger.warn(
        `Refresh token of session ${claims.sid} used twice: the session is deleted`,
      );
      return null;
    }
    await this.noteVisit(account);

    return {
      user: await this.getUser({ _id: claims._id }),
      accessToken: await this.generateAccessToken(account.claims),
      refreshToken: await this.generateRefreshToken(
        { ...account.claims, sid: claims.sid, jti: current.jti },
        current.expiresAt,
      ),
    };
  }

  /**
   * The day of the visit for the number of active people (S9.4): every opening of the site
   * comes here, one write a day. A failure never stops the person at the door.
   */
  private async noteVisit({ claims, lastVisitOn }: Account): Promise<void> {
    const today = leagueDay(new Date());
    if (lastVisitOn?.getTime() === today.getTime()) return;
    try {
      const { on } = await this.features.seenBy(claims.roles);
      if (!on.includes('FF_PUBLIC_SHELL_VISITS')) return;
      await this.userModel
        .updateOne(
          { _id: uuid(claims._id) },
          { $set: { lastVisitOn: today } },
          { timestamps: false },
        )
        .exec();
    } catch (error) {
      this.logger.warn(`The day of a visit is not noted: ${String(error)}`);
    }
  }

  /** Sign-out: the session of this device is deleted, its refresh token stops working at once. */
  public async revokeSession(refreshToken: string): Promise<void> {
    const claims = await this.verifyRefreshToken(refreshToken);
    if (claims?.sid) {
      await this.sessionModel
        .deleteOne({ _id: claims.sid, userId: claims._id })
        .exec();
    }
  }

  /** The session, if this token was replaced in it a moment ago: its `jti` is the one to use now. */
  private async replacementOf(claims: RefreshClaims): Promise<Session | null> {
    const session = await this.sessionModel
      .findOne({ _id: claims.sid, userId: claims._id })
      .lean()
      .exec();

    return session?.previousJti === claims.jti &&
      Date.now() - session.rotatedAt.getTime() <= REFRESH_GRACE_SECONDS * 1000
      ? session
      : null;
  }

  /** The own account: the email is the person's own data, shown to nobody else. */
  public async getUser({ _id }: { _id: string }) {
    const user = await this.userModel
      .findOne({ _id: uuid(_id) })
      .populate(['roles'])
      .exec();

    if (!user) {
      return null;
    }

    return {
      id: String(user._id),
      email: user.email ?? null,
      name: user.name,
      surname: user.surname,
      avatar: user.avatar,
      roles: user.roles.map(role => role.name),
      // With the session, so the first page opens as chosen (S10.169)
      preferences: preferencesOf(user.preferences),
      // What the services said at the last sign-in, next to the own fields: read-only, never the `sub`
      identities: (user.identities ?? []).map(i => ({
        provider: i.provider,
        email: i.email ?? null,
        name: i.name ?? null,
        picture: i.picture ?? null,
        lastSignInAt: i.lastSignInAt?.toISOString() ?? null,
      })),
    };
  }

  /** What the tokens of the account say, and its state: only an active one is let in (S8.21, S8.32). */
  private async accountOf(id: string): Promise<Account | null> {
    const user = await this.userModel
      .findById(uuid(id))
      .populate(['roles'])
      .exec();
    if (!user) return null;

    return {
      claims: {
        _id: String(user._id),
        roles: user.roles.map(role => role.name),
        tv: user.tokenVersion ?? 0,
      },
      state: accountStateOf(user),
      lastVisitOn: user.lastVisitOn,
    };
  }

  /** `algorithms`, issuer and audience are fixed: no `none`, no HS256, no foreign token. */
  private async verify<T extends object = TokenClaims>(
    token: string,
    secret: string,
    audience: string,
  ): Promise<T | null> {
    try {
      return await this.jwtService.verifyAsync<T>(token, {
        secret,
        algorithms: [JWT_ALGORITHM],
        issuer: JWT_ISSUER,
        audience,
      });
    } catch {
      return null;
    }
  }
}
