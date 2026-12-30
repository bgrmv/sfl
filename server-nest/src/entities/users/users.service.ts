import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import {
  accountActionRefusal,
  accountStateOf,
  birthdaysAhead,
  hasAtLeast,
  maySignIn,
  rankOf,
  roleChangeRefusal,
} from '@sfl/domain';
import type {
  AccountAction,
  RoleChangeRefusal,
  ShownBirthday,
} from '@sfl/domain';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type {
  AccountStateInput,
  AdminUser,
  AdminUserUpdateInput,
  AssignableRole,
  Birthday,
  BirthdayInput,
  FanInput,
  Profile,
  Preferences,
  PreferencesInput,
  ProfileInput,
  UserInviteInput,
} from '@sfl/schemas';

import mongoose, { ClientSession, Connection, Model } from 'mongoose';
import { Role } from '../roles/roles.schema';
import { FileLoggerService } from 'src/shared/services/logger.service';
import { ImagesService } from 'src/shared/images/images.service';
import { preferencesOf } from './preferences.schema';
import { mergeUsers } from './merge-users';
import { playerNames, type PlayerNames } from '../players/utils/player-names';
import { IUser, User } from './users.schema';
import { storyAuthorOptions } from './story-authors';
import { createFan, fanOptions, fanTalliesOf, topFans } from './fans';
import { refusal } from 'src/shared/utils/refusal';

const ROLE_REFUSALS: Record<RoleChangeRefusal, string> = {
  unknown: 'Unknown role',
  'own-admin': 'You cannot take the admin role from yourself',
  'target-not-below': 'You can change only people below your level',
  'above-own': 'You can give only roles below your level',
};

/** Nobody does these to the own account: that is how one locks himself out. */
const SELF_REFUSALS: Record<AccountAction, string> = {
  edit: '',
  email: 'You cannot change your own Google address',
  block: 'You cannot block yourself',
  unblock: 'You cannot unblock yourself',
  'unlink-google': 'You cannot unlink your own Google account',
  state: 'You cannot change the state of your own account',
};

const NOT_BELOW = 'You can act only on the accounts of people below your level';

/** Equal for a card: an empty field is the same as a missing one, a date is its time. */
const sameValue = (a: unknown, b: unknown) => {
  const plain = (v: unknown) =>
    v instanceof Date ? v.getTime() : v === '' ? null : (v ?? null);
  return plain(a) === plain(b);
};

/** Who acts on an account: the id and the role names of the token. */
export interface AccountActor {
  id: string;
  roles: string[];
}

/** The person behind the token, as the account rules need it. */
export const actorOf = (req: object): AccountActor => {
  const { user } = req as { user: { _id: unknown; roles?: string[] } };
  return { id: String(user._id), roles: user.roles ?? [] };
};

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private userModel: Model<IUser>,
    // The player and role models are taken by name: UsersService is provided in
    // several modules, and the schema of a player imports this one
    @InjectConnection() private connection: Connection,

    private readonly logger: FileLoggerService,

    private readonly images: ImagesService,
  ) {}

  async createUser(user: {
    email?: string;
    /** The nickname is of the person (S10.155); a taken one is 409. */
    nickname?: string;
    name?: string;
    surname?: string;
    surnameHidden?: boolean;
    nicknameHidden?: boolean;
    birthDate?: Date;
    roles: string[];
  }) {
    if (!user.roles?.length) {
      throw new BadRequestException('A user needs at least one role');
    }

    // The day and the month are shown unless the person hides them (S10.234)
    const birthday = user.birthDate ? { birthdayVisibility: 'day' } : {};
    // A duplicate email is a MongoDB error 11000, the exception filter makes it 409
    // `roles` are role ids as strings: Mongoose casts them to ObjectId
    // No password: the person signs in with Google under the email, if one is set (S8.19)
    const { email, ...rest } = user;
    return await this.userModel.create({
      ...rest,
      ...birthday,
      ...(email ? { email } : {}),
    } as unknown as IUser);
  }

  /** One user of two: see `mergeUsers` (S8.22). */
  async merge(from: string, into: string) {
    const avatarOf = async (id: string) =>
      (
        await this.userModel
          .findById(new mongoose.Types.UUID(id))
          .select('avatar')
          .exec()
      )?.avatar;
    const old = /^[0-9a-f-]{36}$/i.test(from)
      ? await avatarOf(from)
      : undefined;
    const result = await mergeUsers(this.connection, from, into);
    // The photo that did not go to the one who stays belongs to nobody now
    if (old && (await avatarOf(into)) !== old) {
      await this.images.removeAvatar(old);
    }
    return result;
  }

  /** The own account (S10.90): own fields, what the services said, the linked player. The admin area asks
   * for the whole name of the player (S10.95). */
  async profile(
    id: string,
    nameOfPlayer: keyof PlayerNames = 'displayName',
  ): Promise<Profile> {
    const userId = new mongoose.Types.UUID(id);
    const user: any = await this.userModel
      .findById(userId)
      .populate<{ roles: Role[] }>('roles')
      .lean()
      .exec();
    if (!user) throw new NotFoundException(refusal('USER_NOT_FOUND'));
    const player: any = await this.connection
      .model('Player')
      .findOne({ user: userId }, '_id number')
      .lean()
      .exec();

    const names = player
      ? await playerNames(this.connection.model('Player'))
      : null;

    const iso = (date?: Date) => (date ? new Date(date).toISOString() : null);
    return {
      id: String(user._id),
      name: user.name ?? '',
      surname: user.surname ?? '',
      nickname: user.nickname ?? null,
      nicknameHidden: !!user.nicknameHidden,
      surnameHidden: !!user.surnameHidden,
      avatar: user.avatar || null,
      email: user.email ?? null,
      roles: (user.roles as Role[]).map(role => role.name),
      // Never the `sub`: it is the key of the account at the service
      identities: (user.identities ?? []).map((i: any) => ({
        provider: i.provider,
        email: i.email ?? null,
        name: i.name ?? null,
        picture: i.picture ?? null,
        linkedAt: iso(i.linkedAt),
        lastSignInAt: iso(i.lastSignInAt),
      })),
      // The published games as a fan (S10.141): a count, not a role
      fanGames:
        (await fanTalliesOf(this.connection, [String(user._id)])).get(
          String(user._id),
        )?.career ?? 0,
      player: player
        ? {
            id: String(player._id),
            displayName: names?.get(String(player._id))?.[nameOfPlayer] ?? '',
            number: player.number ?? null,
          }
        : null,
    };
  }

  /**
   * The card of an account in Users and access (S10.93): the own fields and the
   * address, only of a person below the actor; nobody changes the own address
   * (ADR 0030, `accountActionRefusal`).
   */
  async updateAccount(
    id: string,
    input: AdminUserUpdateInput,
    actor: AccountActor,
  ): Promise<Profile> {
    const target = await this.guardAccount(id, actor, 'edit');
    if ((input.email ?? null) !== (target.email ?? null)) {
      await this.guardAccount(id, actor, 'email');
    }
    return this.updateProfile(id, input, 'wholeName');
  }

  /**
   * What `actor` does to the account `id`: below the top, only to people of a
   * lower rank, so that nobody takes over the account of a higher person
   * (OWASP A01); nothing that locks the actor himself out. 404, 400 or 403.
   */
  async guardAccount(id: string, actor: AccountActor, action: AccountAction) {
    const target = await this.accountWithRoles(id);
    const refused = accountActionRefusal({
      actor: actor.roles,
      target: (target.roles ?? []).map(role => role.name),
      action,
      self: String(actor.id) === String(id),
    });
    if (refused === 'self')
      throw new BadRequestException(SELF_REFUSALS[action]);
    if (refused) throw new ForbiddenException(NOT_BELOW);
    return target;
  }

  /**
   * As `guardAccount`, with no exception for the own account (S13.1): a link or
   * a merge hands an account over, and nobody below ADMIN does that to the own
   * one. 404 or 403.
   */
  async requireBelow(id: string, actor: AccountActor): Promise<void> {
    const target = await this.accountWithRoles(id);
    const refused = accountActionRefusal({
      actor: actor.roles,
      target: (target.roles ?? []).map(role => role.name),
      action: 'edit',
      self: false,
    });
    if (refused) throw new ForbiddenException(NOT_BELOW);
  }

  /**
   * May a link made by `createdBy` connect a Google account to the user `id`
   * (S13.1)? Asked when the link is used: the roles may have changed since it
   * was made. To a role above USER only a link of a person who is an admin now.
   */
  async mayConnectByLink(id: string, createdBy: string): Promise<boolean> {
    const target = await this.accountWithRoles(id);
    const names = (target.roles ?? []).map(role => role.name);
    if (!hasAtLeast(names, 'MODERATOR')) return true;

    const maker = await this.userModel
      .findById(new mongoose.Types.UUID(createdBy))
      .populate<{ roles: Role[] }>('roles')
      .lean()
      .exec();
    return (
      !!maker &&
      maySignIn(maker) &&
      (maker.roles ?? []).some(role => role.name === 'ADMIN')
    );
  }

  /**
   * Runs `write`, which takes the account `id` away from the admins, and keeps
   * an admin who can sign in: 400 when it is the last one. The check and the
   * write are one transaction, so two admins who remove each other at once do
   * not both pass (S13.14). `write` may run again and writes only by `session`.
   */
  async keepingAnAdmin<T>(
    id: string | mongoose.Types.UUID,
    write: (session: ClientSession) => Promise<T>,
  ): Promise<T> {
    let result!: T;
    await this.connection.transaction(async session => {
      await this.requireOtherAdmin(new mongoose.Types.UUID(id), session);
      result = await write(session);
    });
    return result;
  }

  private async requireOtherAdmin(
    userId: mongoose.Types.UUID,
    session: ClientSession,
  ) {
    const role = await this.roleModel
      .findOne({ name: 'ADMIN' })
      .session(session)
      .lean();
    if (!role) return;
    const isAdmin = await this.userModel
      .exists({ _id: userId, roles: role._id as any })
      .session(session);
    if (!isAdmin) return;

    // The common point of every removal: a second one at once waits its turn here
    await this.roleModel.updateOne(
      { _id: role._id },
      { $inc: { removals: 1 } },
      { session },
    );
    const others = await this.userModel
      .countDocuments({
        roles: role._id as any,
        _id: { $ne: userId },
        blockedAt: null,
        archivedAt: null,
        deceasedAt: null,
        // Nobody signs in to an account with neither
        $or: [
          { 'identities.provider': 'google' },
          { email: { $type: 'string', $ne: '' } },
        ],
      } as any)
      .session(session);
    if (!others) {
      throw new BadRequestException('The league needs at least one admin');
    }
  }

  private async accountWithRoles(id: string) {
    const target = await this.userModel
      .findById(new mongoose.Types.UUID(id))
      .populate<{ roles: Role[] }>('roles')
      .lean()
      .exec();
    if (!target) throw new NotFoundException(refusal('USER_NOT_FOUND'));
    return target;
  }

  /**
   * The person behind a player, changed through the card of the player (S13.1):
   * the same rules as `updateAccount`. The form sends the whole card, so only
   * the values that differ count: the football fields of a higher person are
   * still saved.
   */
  async patchPerson(
    id: string,
    body: Partial<IUser>,
    actor: AccountActor,
  ): Promise<void> {
    if (!Object.keys(body).length) return;
    const target = await this.accountWithRoles(id);
    const changed = Object.entries(body).filter(
      ([key, value]) =>
        !sameValue(
          value,
          // Absent is the same as not hidden
          (target as unknown as Record<string, unknown>)[key] ??
            (typeof value === 'boolean' ? false : undefined),
        ),
    );
    if (!changed.length) return;

    await this.guardAccount(id, actor, 'edit');
    if (changed.some(([key]) => key === 'email')) {
      await this.guardAccount(id, actor, 'email');
    }
    await this.patch(id, Object.fromEntries(changed));
  }

  /**
   * The person changes the own fields only (S10.90); an admin also the address
   * (S10.93). A taken nickname or address is 409.
   */
  async updateProfile(
    id: string,
    input: ProfileInput | AdminUserUpdateInput,
    nameOfPlayer: keyof PlayerNames = 'displayName',
  ): Promise<Profile> {
    const { nickname, ...rest } = input;
    const { email, ...fields } = rest as Partial<AdminUserUpdateInput>;
    const set = {
      ...fields,
      ...(nickname ? { nickname } : {}),
      ...(email ? { email } : {}),
    };
    const unset = {
      ...(nickname ? {} : { nickname: '' }),
      ...('email' in rest && !email ? { email: '' } : {}),
    };
    const res = await this.userModel
      .updateOne(
        { _id: new mongoose.Types.UUID(id) },
        { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
      )
      .exec();
    if (!res.matchedCount)
      throw new NotFoundException(refusal('USER_NOT_FOUND'));
    return this.profile(id, nameOfPlayer);
  }

  /** The person hides the own surname (S10.168) or nickname (S10.218) on the site, or opens it again. */
  async setHidden(
    id: string,
    what: 'surnameHidden' | 'nicknameHidden',
    hidden: boolean,
  ): Promise<Profile> {
    const res = await this.userModel
      .updateOne(
        { _id: new mongoose.Types.UUID(id) },
        { $set: { [what]: hidden } },
      )
      .exec();
    if (!res.matchedCount)
      throw new NotFoundException(refusal('USER_NOT_FOUND'));
    return this.profile(id);
  }

  /** The own birthday (S10.180): the date an admin wrote down is seen here too. */
  async birthdayOf(id: string): Promise<Birthday> {
    const user = await this.userModel
      .findById(new mongoose.Types.UUID(id), 'birthDate birthdayVisibility')
      .lean()
      .exec();
    if (!user) throw new NotFoundException(refusal('USER_NOT_FOUND'));
    return {
      birthDate: user.birthDate?.toISOString().slice(0, 10) ?? null,
      // A date from before S10.234 is not shown until the migration `show-birthdays`
      visibility:
        user.birthdayVisibility ?? (user.birthDate ? 'hidden' : 'day'),
    };
  }

  /** The person sets the date and who is told; without a date only "hide" is worth keeping. */
  async setBirthday(
    id: string,
    { birthDate, visibility }: BirthdayInput,
  ): Promise<Birthday> {
    await this.patch(id, {
      birthDate: birthDate ? new Date(`${birthDate}T00:00:00.000Z`) : null,
      birthdayVisibility:
        birthDate || visibility === 'hidden' ? visibility : null,
    });
    return this.birthdayOf(id);
  }

  /** The birthdays of this month and the next three (S10.235): who is shown and may sign in; `id` is the account. */
  async birthdays(today = new Date()): Promise<ShownBirthday[]> {
    const users = await this.userModel
      .find(
        {
          birthdayVisibility: { $in: ['day', 'age'] },
          birthDate: { $ne: null },
        },
        'birthDate birthdayVisibility blockedAt archivedAt deceasedAt',
      )
      .exec();
    return birthdaysAhead(
      users
        .filter(user => maySignIn(user))
        .map(user => ({
          id: String(user._id),
          birthDate: user.birthDate,
          birthdayVisibility: user.birthdayVisibility,
        })),
      today,
    );
  }

  /** Changes only the preferences sent (S10.169); `null` gives one back to the site. */
  async updatePreferences(
    id: string,
    input: PreferencesInput,
  ): Promise<Preferences> {
    const fields = Object.entries(input).filter(([, v]) => v !== undefined);
    const path = (entries: [string, unknown][], value?: '') =>
      Object.fromEntries(
        entries.map(([key, v]) => [`preferences.${key}`, value ?? v]),
      );
    const set = fields.filter(([, v]) => v !== null);
    const unset = fields.filter(([, v]) => v === null);
    const user = await this.userModel
      .findByIdAndUpdate(
        new mongoose.Types.UUID(id),
        {
          ...(set.length ? { $set: path(set) } : {}),
          ...(unset.length ? { $unset: path(unset, '') } : {}),
        },
        { returnDocument: 'after' },
      )
      .exec();
    if (!user) throw new NotFoundException(refusal('USER_NOT_FOUND'));
    return preferencesOf(user.preferences);
  }

  /**
   * An admin invites a person by the Google address (S10.93): an account
   * without a player; the person signs in with Google under the address.
   */
  async invite(
    input: UserInviteInput,
    actor: { roles: string[] },
  ): Promise<AdminUser> {
    const refused = roleChangeRefusal({
      actor: actor.roles,
      target: [],
      next: [input.role],
      self: false,
    });
    if (refused) throw new BadRequestException(ROLE_REFUSALS[refused]);

    const roles = await this.findRoles([input.role]);
    const user = await this.createUser({
      name: input.name,
      surname: input.surname,
      email: input.email,
      roles: roles.map(role => String(role._id)),
    });
    return this.adminRow(String(user._id));
  }

  getsUsers() {
    return this.userModel.find().exec();
  }

  private get roleModel(): Model<Role> {
    return this.connection.model<Role>(Role.name);
  }

  /** Accounts for the staff: who they are, the address, the photo, the last sign-in. Never the Google id. */
  /** The accounts a story may be signed by (S10.132). */
  storyAuthors() {
    return storyAuthorOptions(this.connection);
  }

  /** Who may be chosen as a fan (S10.141). */
  fanOptions() {
    return fanOptions(this.connection);
  }

  /** Writes a new fan down (S10.141). */
  /** The games of the people as fans (S10.141), by season and over the career. */
  fanTallies(userIds: readonly string[]) {
    return fanTalliesOf(this.connection, userIds);
  }

  /** The best fans over the career or in a season (S10.141). */
  topFans(query: { season?: number; limit: number }) {
    return topFans(this.connection, query);
  }

  createFan(input: FanInput) {
    return createFan(this.connection, input);
  }

  async listForAdmin(): Promise<AdminUser[]> {
    const users = await this.userModel
      .find()
      .populate<{ roles: Role[] }>('roles')
      .exec();

    return users.map((u: any) => ({
      id: String(u._id),
      name: u.name ?? '',
      surname: u.surname ?? '',
      nickname: u.nickname,
      surnameHidden: !!u.surnameHidden,
      nicknameHidden: !!u.nicknameHidden,
      email: u.email ?? null,
      picture: google(u)?.picture ?? null,
      lastSignInAt: lastSignIn(u),
      roles: (u.roles as Role[]).map(role => role.name),
      hasGoogle: (u.identities ?? []).some(
        (i: { provider: string }) => i.provider === 'google',
      ),
      blocked: u.blockedAt
        ? {
            at: new Date(u.blockedAt).toISOString(),
            reason: u.blockReason ?? '',
          }
        : null,
      state: accountStateOf(u),
      stateAt: (u.deceasedAt ?? u.archivedAt)?.toISOString() ?? null,
    }));
  }

  private async adminRow(id: string): Promise<AdminUser> {
    return (await this.listForAdmin()).find(row => row.id === String(id))!;
  }

  /**
   * Keeps the account out (S8.21): no sign-in, every session ends now, no
   * change in the person's name even with a live access token. Nobody blocks
   * himself, and one admin who is not blocked stays.
   */
  async block(
    id: string,
    reason: string,
    actor: AccountActor,
  ): Promise<AdminUser> {
    await this.guardAccount(id, actor, 'block');
    const actorId = actor.id;
    const userId = new mongoose.Types.UUID(id);
    const user = await this.userModel.findById(userId).lean().exec();
    if (!user) throw new NotFoundException(refusal('USER_NOT_FOUND'));

    await this.keepingAnAdmin(userId, async session => {
      await this.userModel
        .updateOne(
          { _id: userId },
          {
            $set: {
              blockedAt: new Date(),
              blockedBy: String(actorId),
              blockReason: reason,
            },
            $inc: { tokenVersion: 1 },
          },
          { session },
        )
        .exec();
      await this.connection
        .model('Session')
        .deleteMany({ userId: String(id) }, { session })
        .exec();
    });
    return this.adminRow(id);
  }

  /** Lets the account in again (S8.21): the person signs in anew. */
  async unblock(id: string, actor: AccountActor): Promise<AdminUser> {
    await this.guardAccount(id, actor, 'unblock');
    const res = await this.userModel
      .updateOne(
        { _id: new mongoose.Types.UUID(id) },
        { $unset: { blockedAt: '', blockedBy: '', blockReason: '' } },
      )
      .exec();
    if (!res.matchedCount)
      throw new NotFoundException(refusal('USER_NOT_FOUND'));
    return this.adminRow(id);
  }

  /**
   * The state instead of deletion (S8.32): archived and deceased close the sign-in and end
   * every session, `active` takes both away. A repeat keeps the first date; a block is
   * separate and stays. Nobody changes the own state, and one admin who can sign in stays.
   */
  async setState(
    id: string,
    state: AccountStateInput['state'],
    actor: AccountActor,
  ): Promise<AdminUser> {
    await this.guardAccount(id, actor, 'state');
    if (state === 'active') {
      await this.userModel
        .updateOne(
          { _id: new mongoose.Types.UUID(id) },
          { $unset: { archivedAt: '', deceasedAt: '' } },
        )
        .exec();
    } else if (state === 'archived') {
      await this.close(id, 'archivedAt', { archivedAt: null }, 'deceasedAt');
    } else {
      await this.close(id, 'deceasedAt', { deceasedAt: null }, 'archivedAt');
    }
    return this.adminRow(id);
  }

  /**
   * Into the archive instead of deletion (S8.32), by whoever removes players. The mark of a
   * deceased person is not replaced: 409, only `setState` takes it away.
   */
  async archive(id: string, actor: AccountActor): Promise<void> {
    const target = await this.guardAccount(id, actor, 'state');
    if (target.deceasedAt) {
      throw new ConflictException('The person is marked as deceased');
    }
    await this.close(id, 'archivedAt', { archivedAt: null, deceasedAt: null });
  }

  /** Closes the account at once: the date of the state, no other state, no session. */
  private async close(
    id: string,
    set: 'archivedAt' | 'deceasedAt',
    filter: Partial<Record<'archivedAt' | 'deceasedAt', null>>,
    unset?: 'archivedAt' | 'deceasedAt',
  ) {
    const _id = new mongoose.Types.UUID(id);
    await this.keepingAnAdmin(_id, async session => {
      await this.userModel
        .updateOne(
          { _id, ...filter },
          {
            $set: { [set]: new Date() },
            ...(unset ? { $unset: { [unset]: '' } } : {}),
            $inc: { tokenVersion: 1 },
          },
          { session },
        )
        .exec();
      await this.connection
        .model('Session')
        .deleteMany({ userId: String(id) }, { session })
        .exec();
      await this.forgetNotifications(id, session);
    });
  }

  /**
   * Replaces the roles of a user. Who may give which role is the hierarchy of
   * `@sfl/domain` (S8.24): nobody takes the admin role from himself, and the
   * last admin stays, so the league never locks itself out. The sessions of
   * the person end, so that a lowered level works at once.
   */
  async setRoles(
    id: string,
    names: AssignableRole[],
    actor: { id: string; roles: string[] },
  ): Promise<AdminUser> {
    const userId = new mongoose.Types.UUID(id);
    const user = await this.userModel
      .findById(userId)
      .populate<{ roles: Role[] }>('roles')
      .lean()
      .exec();
    if (!user) throw new NotFoundException(refusal('USER_NOT_FOUND'));

    const next = [...new Set(names)];
    const current = (user.roles as unknown as Role[]).map(role => role.name);
    const refused = roleChangeRefusal({
      actor: actor.roles,
      target: current,
      next,
      self: String(actor.id) === String(id),
    });
    if (refused) throw new BadRequestException(ROLE_REFUSALS[refused]);

    // The address may have been set by a lower person: whoever signs in with it
    // gets the account, so it is checked before the role, not after (S13.1)
    if (
      rankOf(next) > rankOf(current) &&
      hasAtLeast(next, 'MODERATOR') &&
      user.email &&
      !google(user as { identities?: Identity[] })
    ) {
      throw new ConflictException(
        'Nobody has signed in with the address of this account yet: let the person sign in first, or remove the address, give the role and set the address again',
      );
    }

    const roles = await this.findRoles(next);
    const write = (session?: ClientSession) =>
      this.userModel
        .updateOne(
          { _id: userId },
          {
            $set: { roles: roles.map(role => role._id) },
            $inc: { tokenVersion: 1 },
          },
          { session },
        )
        .exec();
    await (next.includes('ADMIN')
      ? write()
      : this.keepingAnAdmin(userId, write));

    return this.adminRow(id);
  }

  /** The documents of the roles; a missing one is an error, never a lost role (S8.24). */
  private async findRoles(names: string[]) {
    const roles = await this.roleModel
      .find({ name: { $in: names } })
      .lean()
      .exec();
    const missing = names.filter(name => !roles.some(r => r.name === name));
    if (missing.length) {
      throw new InternalServerErrorException(
        `Role ${missing.join(', ')} is missing in the database: run the migration ensure-roles`,
      );
    }
    return roles;
  }

  getUserById(id: string | mongoose.Types.UUID) {
    return this.userModel
      .findById(new mongoose.Types.UUID(id))
      .populate(['roles'])
      .exec();
  }

  updateUser(id: string | mongoose.Types.UUID, updateUserDto: any) {
    return this.userModel
      .findByIdAndUpdate(new mongoose.Types.UUID(id), updateUserDto, {
        returnDocument: 'after',
      })
      .exec();
  }

  async patch(id: string | mongoose.Types.UUID, body: Partial<IUser>) {
    // `null` removes the field instead of storing a null
    const set: Record<string, unknown> = {};
    const unset: Record<string, ''> = {};
    for (const [key, value] of Object.entries(body)) {
      if (value === null) unset[key] = '';
      else set[key] = value;
    }
    const _id = new mongoose.Types.UUID(id);
    if (!('birthdayVisibility' in body) && 'birthDate' in body) {
      // A new date is shown (S10.234); without a date nothing stays but the choice to hide
      await this.userModel
        .updateOne(
          body.birthDate
            ? { _id, birthdayVisibility: { $exists: false } }
            : { _id, birthdayVisibility: { $ne: 'hidden' } },
          body.birthDate
            ? { $set: { birthdayVisibility: 'day' } }
            : { $unset: { birthdayVisibility: '' } },
        )
        .exec();
    }

    const user = await this.userModel
      .findOneAndUpdate(
        { _id },
        {
          ...(Object.keys(set).length ? { $set: set } : {}),
          ...(Object.keys(unset).length ? { $unset: unset } : {}),
        },
        { returnDocument: 'after' },
      )
      .exec();

    if (!user) {
      throw new NotFoundException(refusal('USER_NOT_FOUND'));
    }

    return user;
  }

  /**
   * Forgets the Google account of the user (S8.19): the next sign-in with Google
   * under the email links a new one. For a wrong email or a lost account; every
   * session ends. Returns false if there is no such user.
   */
  async detachGoogle(id: string, actor: AccountActor): Promise<boolean> {
    await this.guardAccount(id, actor, 'unlink-google');
    const user = await this.userModel
      .findByIdAndUpdate(new mongoose.Types.UUID(id), {
        $pull: { identities: { provider: 'google' } },
        $inc: { tokenVersion: 1 },
      })
      .exec();

    return !!user;
  }

  /**
   * The person leaves, the record stays (S8.4): no name, surname, avatar, birth date, country,
   * email or Google account, so nobody signs in as this user again, and every
   * session ends. Safe to repeat. Only the own account or one below (S13.1).
   */
  async anonymize(id: string, actor: AccountActor): Promise<boolean> {
    await this.guardAccount(id, actor, 'edit');
    const userId = new mongoose.Types.UUID(id);
    const user = await this.keepingAnAdmin(userId, async session => {
      await this.forgetNotifications(id, session);
      return await this.userModel
        .findByIdAndUpdate(
          userId,
          {
            $set: { name: '', surname: '', avatar: '' },
            // `age` and the password are fields of old schemas: documents that still have them lose them too
            $unset: {
              age: '',
              birthDate: '',
              birthdayVisibility: '',
              country: '',
              email: '',
              identities: '',
              nickname: '',
              surnameHidden: '',
              nicknameHidden: '',
              preferences: '',
              lastVisitOn: '',
              googleSub: '',
              password: '',
              passwordAlgorithm: '',
            },
            $inc: { tokenVersion: 1 },
          },
          { session },
        )
        .exec();
    });
    // `user` is the record before the change
    await this.images.removeAvatar(user?.avatar);

    return !!user;
  }

  /** What waited for the person waits for nobody (S10.159). */
  private async forgetNotifications(id: string, session: ClientSession) {
    await this.connection
      .model('Notification')
      .deleteMany({ accountId: String(id) }, { session })
      .exec();
  }

  /** Only the rollback of a failed creation (S8.32): nobody else is deleted, see `setState`. */
  async deleteUserById(id: string | mongoose.Types.UUID) {
    const user = await this.userModel
      .findByIdAndDelete(new mongoose.Types.UUID(id))
      .exec();
    await this.images.removeAvatar(user?.avatar);
    return user;
  }
}

type Identity = { provider: string; picture?: string; lastSignInAt?: Date };

const google = (user: { identities?: Identity[] }) =>
  (user.identities ?? []).find(i => i.provider === 'google');

/** The latest sign-in through any service; `null` if the person has not signed in. */
function lastSignIn(user: { identities?: Identity[] }): string | null {
  const times = (user.identities ?? [])
    .map(i => (i.lastSignInAt ? new Date(i.lastSignInAt).getTime() : 0))
    .filter(Boolean);
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
}
