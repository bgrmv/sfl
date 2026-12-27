import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import type { PlayerClaim as PlayerClaimDTO } from '@sfl/schemas';
import { publicNickname } from '@sfl/domain';
import mongoose, { Connection, Model, Types } from 'mongoose';

import { playerNames } from '../players/utils/player-names';
import { PlayerClaim } from './player-claim.schema';
import { User } from './users.schema';
import { AccountActor, UsersService } from './users.service';
import { PERSON_NAME_FIELDS } from './visitor-name';
import { refusal } from 'src/shared/utils/refusal';

/** Why the other pending claims on a player end when one is approved. */
const TAKEN = 'The player was linked to another account';

type StoredClaim = PlayerClaim & { _id: Types.ObjectId };
type PlayerRow = {
  _id: Types.ObjectId;
  number?: number;
  user?: unknown;
};
type UserRow = {
  _id: unknown;
  name?: string;
  surname?: string;
  nickname?: string;
  surnameHidden?: boolean;
  nicknameHidden?: boolean;
  email?: string;
  identities?: {
    provider: string;
    name?: string;
    email?: string;
    picture?: string;
  }[];
  archivedAt?: Date;
  deceasedAt?: Date;
};

/** A user id as the database keeps it; typed as the schema's string. */
const uuid = (id: string) => new mongoose.Types.UUID(id) as unknown as string;

/**
 * "This is me" (S10.91, ADR 0027): a person claims a player, the staff
 * approves (the person is merged into the user of the player, S8.22) or
 * rejects with a reason.
 */
@Injectable()
export class PlayerClaimsService {
  constructor(
    @InjectModel(PlayerClaim.name) private readonly claims: Model<PlayerClaim>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectConnection() private readonly connection: Connection,
    private readonly usersService: UsersService,
  ) {}

  private get players() {
    return this.connection.model('Player');
  }

  async create(
    userId: string,
    input: { playerId: string; message?: string },
  ): Promise<PlayerClaimDTO> {
    if (await this.players.exists({ user: uuid(userId) })) {
      throw new BadRequestException(refusal('LINKED_TO_PLAYER'));
    }
    await this.claimable(input.playerId);
    if (await this.claims.exists({ userId, status: 'pending' })) {
      throw new ConflictException(refusal('CLAIM_WAITING'));
    }
    const created = await this.claims.create({
      userId,
      playerId: new Types.ObjectId(input.playerId),
      ...(input.message ? { message: input.message } : {}),
    });
    return (await this.present([created.toObject() as StoredClaim]))[0];
  }

  /** The latest claim of the person, any status, or null. */
  async mine(userId: string): Promise<PlayerClaimDTO | null> {
    const last = await this.claims
      .findOne({ userId })
      .sort({ createdAt: -1, _id: -1 })
      .lean<StoredClaim>();
    return last ? (await this.present([last]))[0] : null;
  }

  async cancel(userId: string, id: string): Promise<PlayerClaimDTO> {
    const claim = await this.claims
      .findOneAndUpdate(
        { _id: id, userId, status: 'pending' },
        { $set: { status: 'cancelled', decidedAt: new Date() } },
        { returnDocument: 'after' },
      )
      .lean<StoredClaim>();
    if (!claim) throw new NotFoundException(refusal('CLAIM_NOT_FOUND'));
    return (await this.present([claim]))[0];
  }

  async queue(): Promise<PlayerClaimDTO[]> {
    const pending = await this.claims
      .find({ status: 'pending' })
      .sort({ createdAt: 1 })
      .lean<StoredClaim[]>();
    return this.present(pending, true);
  }

  /** Never the own claim: another person checks who one is (S13.1). */
  async approve(id: string, actor: AccountActor) {
    const by = actor.id;
    const claim = await this.pending(id);
    if (claim.userId === by) {
      throw new ForbiddenException('You cannot approve your own claim');
    }
    const into = await this.link(claim.userId, String(claim.playerId), actor);
    const decided = await this.decide(id, by, 'approved');
    await this.claims.updateMany(
      { playerId: claim.playerId, status: 'pending' },
      {
        $set: {
          status: 'rejected',
          reason: TAKEN,
          decidedBy: by,
          decidedAt: new Date(),
        },
      },
    );
    return { ...decided, userId: into };
  }

  async reject(id: string, by: string, reason: string) {
    await this.pending(id);
    return this.decide(id, by, 'rejected', reason);
  }

  /**
   * The person becomes the user of the player: everything of the person moves
   * to it and the person's own record goes (S8.22). The user of the player
   * stays, so the league data of the player keep their account. Both accounts
   * must be below the actor (S13.1).
   */
  async link(
    userId: string,
    playerId: string,
    actor: AccountActor,
  ): Promise<string> {
    if (!(await this.users.exists({ _id: uuid(userId) }))) {
      throw new NotFoundException(refusal('USER_NOT_FOUND'));
    }
    if (await this.players.exists({ user: uuid(userId) })) {
      throw new BadRequestException('The person is already linked to a player');
    }
    const player = await this.claimable(playerId);
    const into = String(player.user);
    await this.usersService.requireBelow(userId, actor);
    await this.usersService.requireBelow(into, actor);
    await this.usersService.merge(userId, into);
    return into;
  }

  /** A player whose account has no sign-in yet: only such a player can be claimed. */
  private async claimable(playerId: string): Promise<PlayerRow> {
    const player = await this.players.findById(playerId).lean<PlayerRow>();
    if (!player?.user) throw new NotFoundException(refusal('PLAYER_NOT_FOUND'));
    const owner = await this.users
      .findById(player.user, 'identities archivedAt deceasedAt')
      .lean<UserRow>();
    if (owner?.identities?.length) {
      throw new ConflictException(refusal('PLAYER_TAKEN'));
    }
    if (owner?.archivedAt || owner?.deceasedAt) {
      throw new ConflictException(refusal('PLAYER_CLOSED'));
    }
    return player;
  }

  private async pending(id: string): Promise<StoredClaim> {
    const claim = await this.claims.findById(id).lean<StoredClaim>();
    if (!claim) throw new NotFoundException(refusal('CLAIM_NOT_FOUND'));
    if (claim.status !== 'pending') {
      throw new ConflictException(refusal('CLAIM_DECIDED'));
    }
    return claim;
  }

  private async decide(
    id: string,
    by: string,
    status: 'approved' | 'rejected',
    reason?: string,
  ): Promise<PlayerClaimDTO> {
    const claim = await this.claims
      .findOneAndUpdate(
        { _id: id, status: 'pending' },
        {
          $set: {
            status,
            decidedBy: by,
            decidedAt: new Date(),
            ...(reason ? { reason } : {}),
          },
        },
        { returnDocument: 'after' },
      )
      .lean<StoredClaim>();
    if (!claim) throw new ConflictException(refusal('CLAIM_DECIDED'));
    return (await this.present([claim], true))[0];
  }

  private async present(
    claims: StoredClaim[],
    staff = false,
  ): Promise<PlayerClaimDTO[]> {
    const players = await this.players
      .find({ _id: { $in: claims.map(c => c.playerId) } })
      .lean<PlayerRow[]>();
    const playerUsers = await this.users
      .find(
        { _id: { $in: players.map(p => p.user).filter(Boolean) as string[] } },
        PERSON_NAME_FIELDS,
      )
      .lean<UserRow[]>();
    const claimants = staff
      ? await this.users
          .find({ _id: { $in: claims.map(c => uuid(c.userId)) } })
          .lean<UserRow[]>()
      : [];
    const names = await playerNames(this.players);
    const byPlayer = new Map(players.map(p => [String(p._id), p]));
    const byUser = new Map(
      [...playerUsers, ...claimants].map(u => [String(u._id), u]),
    );

    return claims.map(c => {
      const p = byPlayer.get(String(c.playerId));
      const pu = p ? byUser.get(String(p.user)) : undefined;
      const hidden = !staff && !!pu?.surnameHidden;
      const person = staff ? byUser.get(c.userId) : undefined;
      const google = person?.identities?.find(i => i.provider === 'google');
      return {
        id: String(c._id),
        status: c.status as PlayerClaimDTO['status'],
        message: c.message ?? null,
        reason: c.reason ?? null,
        createdAt: new Date(c.createdAt ?? Date.now()).toISOString(),
        decidedAt: c.decidedAt ? new Date(c.decidedAt).toISOString() : null,
        player: {
          id: String(c.playerId),
          displayName:
            names.get(String(c.playerId))?.[
              staff ? 'wholeName' : 'displayName'
            ] ?? '',
          nickname: staff ? (pu?.nickname ?? '') : publicNickname(pu ?? {}),
          number: p?.number ?? null,
          name: pu?.name || null,
          surname: hidden ? null : pu?.surname || null,
        },
        ...(staff
          ? {
              claimant: {
                id: c.userId,
                name: person?.name ?? '',
                surname: person?.surname ?? '',
                nickname: person?.nickname ?? null,
                email: person?.email ?? null,
                google: google
                  ? {
                      name: google.name ?? null,
                      email: google.email ?? null,
                      picture: google.picture ?? null,
                    }
                  : null,
              },
            }
          : {}),
      };
    });
  }
}
